import { createAdapterGateway, classifyAdapterError, redactRunnerSecrets } from "./adapterSafetyHarness.js";

const MAX_TASKS = 100;
const MAX_CONCURRENCY = 10;
const TERMINAL = new Set(["PROPOSAL_READY_REVIEW_REQUIRED", "FAILED", "BLOCKED", "DEPENDENCY_BLOCKED", "CANCELLED"]);

function validateTasks(tasks) {
  if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > MAX_TASKS) throw new Error("Offline batch must contain 1 to 100 tasks");
  const ids = new Set();
  for (const task of tasks) {
    if (!task || !Number.isSafeInteger(task.id) || task.id < 1 || ids.has(task.id)) throw new Error("Tasks require unique positive integer IDs");
    ids.add(task.id);
    if (typeof task.title !== "string" || !task.title.trim() || task.title.length > 160) throw new Error("Task title is invalid");
    if (task.dependsOn !== undefined && (!Array.isArray(task.dependsOn) || task.dependsOn.some(id => !Number.isSafeInteger(id) || id < 1 || id === task.id))) throw new Error("Task dependencies are invalid");
  }
  for (const task of tasks) for (const id of task.dependsOn ?? []) if (!ids.has(id)) throw new Error("Unknown task dependency: " + id);
}

function buildWaves(tasks) {
  const pending = new Map(tasks.map(task => [task.id, task]));
  const done = new Set();
  const waves = [];
  while (pending.size) {
    const wave = [...pending.values()].filter(task => (task.dependsOn ?? []).every(id => done.has(id)));
    if (!wave.length) throw new Error("Task dependency cycle detected");
    waves.push(wave);
    for (const task of wave) { pending.delete(task.id); done.add(task.id); }
  }
  return waves;
}

export async function executeOfflineMockBatch({
  tasks, adapter, concurrency = 4, timeoutMs = 10_000,
  signal, onUpdate = async () => {}, proposalReview = async () => ({ accepted: false, reason: "Human review required" })
} = {}) {
  validateTasks(tasks);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY) throw new Error("Concurrency must be between 1 and 10");
  if (typeof onUpdate !== "function" || typeof proposalReview !== "function") throw new Error("Callbacks must be functions");
  const gateway = createAdapterGateway({ adapter, timeoutMs });
  const waves = buildWaves(tasks);
  const records = new Map();
  let active = 0, peak = 0, completed = 0;
  const publish = async record => { await onUpdate({ ...record }); };
  for (let waveIndex = 0; waveIndex < waves.length; waveIndex++) {
    const wave = waves[waveIndex];
    const eligible = [];
    for (const task of wave) {
      if (signal?.aborted) {
        const record = { id: task.id, status: "CANCELLED", attempts: 0, wave: waveIndex + 1, error: "Batch cancelled before task start", proposal: null };
        records.set(task.id, record); await publish(record); continue;
      }
      const blockedBy = (task.dependsOn ?? []).filter(id => records.get(id)?.status !== "PROPOSAL_READY_REVIEW_REQUIRED");
      if (blockedBy.length) {
        const record = { id: task.id, status: "DEPENDENCY_BLOCKED", attempts: 0, wave: waveIndex + 1, blockedBy, error: "Prerequisite proposal did not reach review", proposal: null };
        records.set(task.id, record); await publish(record);
      } else eligible.push(task);
    }
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, eligible.length) }, async () => {
      while (cursor < eligible.length) {
        const task = eligible[cursor++];
        if (signal?.aborted) {
          const record = { id: task.id, status: "CANCELLED", attempts: 0, wave: waveIndex + 1, error: "Batch cancelled before task start", proposal: null };
          records.set(task.id, record); await publish(record); continue;
        }
        active++; peak = Math.max(peak, active);
        let record;
        try {
          const proposal = await gateway.propose({ taskId: task.id, id: task.id, title: task.title, context: task.context ?? "" }, { signal });
          const review = await proposalReview({ task: { id: task.id, title: task.title }, proposal });
          record = {
            id: task.id,
            status: "PROPOSAL_READY_REVIEW_REQUIRED",
            attempts: 1,
            wave: waveIndex + 1,
            proposal,
            review: { accepted: review?.accepted === true, reason: redactRunnerSecrets(review?.reason ?? "Human review required") },
            committed: false, executed: false, merged: false, deployed: false
          };
        } catch (error) {
          const classified = classifyAdapterError(error);
          record = { id: task.id, status: classified.kind === "CANCELLED" ? "CANCELLED" : "FAILED", attempts: 1, wave: waveIndex + 1, error: classified.message, errorKind: classified.kind, retryable: classified.retryable, proposal: null, committed: false, executed: false, merged: false, deployed: false };
        } finally { active--; }
        records.set(task.id, record); completed++; await publish(record);
      }
    });
    await Promise.all(workers);
  }
  const results = tasks.map(task => records.get(task.id));
  return {
    results,
    summary: {
      total: results.length,
      proposalReady: results.filter(r => r.status === "PROPOSAL_READY_REVIEW_REQUIRED").length,
      failed: results.filter(r => r.status === "FAILED").length,
      blocked: results.filter(r => r.status === "BLOCKED" || r.status === "DEPENDENCY_BLOCKED").length,
      cancelled: results.filter(r => r.status === "CANCELLED").length,
      completed,
      peakConcurrency: peak,
      waveCount: waves.length,
      allSideEffectsDisabled: results.every(r => r.committed === false && r.executed === false && r.merged === false && r.deployed === false)
    }
  };
}

export function validateRunnerQueueState(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("Queue state must be an object");
  if (state.schemaVersion !== 1 || !Array.isArray(state.tasks) || state.tasks.length > MAX_TASKS) throw new Error("Queue schema is unsupported or too large");
  const ids = new Set();
  for (const task of state.tasks) {
    if (!task || !Number.isSafeInteger(task.id) || task.id < 1 || ids.has(task.id)) throw new Error("Queue task IDs must be unique positive integers");
    ids.add(task.id);
    if (!["READY", "PLANNED", "RUNNING", "PASSED", "FAILED", "BLOCKED", "RETIRED"].includes(task.status)) throw new Error("Queue task status is invalid");
    if (typeof task.handler !== "string" || !task.handler) throw new Error("Queue handler is required");
    if (!Number.isInteger(task.attempts ?? 0) || (task.attempts ?? 0) < 0 || (task.attempts ?? 0) > 3) throw new Error("Queue attempts are outside bounds");
  }
  return { valid: true, taskCount: state.tasks.length, recoveredRunningCount: state.tasks.filter(t => t.status === "RUNNING").length };
}

export function buildRunnerHealthSnapshot({ state, lastHeartbeatAt, now = Date.now(), staleAfterMs = 30_000, workerStatus = "unknown" } = {}) {
  const validation = validateRunnerQueueState(state);
  if (!Number.isFinite(lastHeartbeatAt) || !Number.isFinite(now) || !Number.isInteger(staleAfterMs) || staleAfterMs < 1000) throw new Error("Health timestamps and stale threshold are invalid");
  const ageMs = Math.max(0, now - lastHeartbeatAt);
  const counts = Object.fromEntries(["READY", "PLANNED", "RUNNING", "PASSED", "FAILED", "BLOCKED", "RETIRED"].map(status => [status, state.tasks.filter(t => t.status === status).length]));
  return {
    status: ageMs > staleAfterMs ? "STALE" : "HEALTHY",
    workerStatus,
    heartbeatAgeMs: ageMs,
    queue: counts,
    taskCount: validation.taskCount,
    recoveredRunningCount: validation.recoveredRunningCount,
    generatedAt: new Date(now).toISOString()
  };
}

export function validateAndroidTestReadiness({ appId, appName, webDir, androidScheme, allowMixedContent, buildScript } = {}) {
  const issues = [];
  if (typeof appId !== "string" || !/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(appId)) issues.push("Invalid Android application ID");
  if (typeof appName !== "string" || !appName.trim()) issues.push("Application name is missing");
  if (webDir !== "dist") issues.push("Capacitor webDir should target the Vite dist directory");
  if (androidScheme !== "https") issues.push("Android scheme should use HTTPS");
  if (allowMixedContent !== false) issues.push("Mixed content must remain disabled");
  if (!["npm run build:android", "vite build --base=./"].includes(buildScript)) issues.push("Android build must use a relative asset base");
  return { ready: issues.length === 0, issues, checks: 6 };
}
