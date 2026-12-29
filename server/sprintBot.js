import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const execFileAsync = promisify(execFile);
const HOUR_MS = 60 * 60 * 1000;
const SPRINT_MS = 12 * HOUR_MS;
const EXTENSION_MS = 4 * HOUR_MS;
const MAX_SPRINT_MS = SPRINT_MS + EXTENSION_MS;
const MAX_DIAGNOSTIC_CHARS = 400;
function redactDiagnosticMessage(value, secrets = []) {
  let message = String(value ?? "Task failed");
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length >= 4) message = message.split(secret).join("[REDACTED]");
  }
  return message
    .replace(/(authorization\s*[:=]\s*)(?:bearer\s+)?[^\s,;]+/gi, "$1[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\b(TITAN_ACCESS_CODE|HF_TOKEN|(?:[A-Z0-9_]*(?:API|ACCESS|AUTH|SECRET|TOKEN|KEY)[A-Z0-9_]*))\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1$2[REDACTED]")
    .replace(/(https?:\/\/)[^/@\s]+:[^/@\s]+@/gi, "$1[REDACTED]@")
    .replace(/([?&](?:token|access_token|api_key|key|password|secret)=)[^&#\s]+/gi, "$1[REDACTED]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,})\b/g, "[REDACTED]")
    .slice(0, MAX_DIAGNOSTIC_CHARS);
}

export function sprintExtensionGuard({ pendingTasks = 0, zeroSpendConfirmed = false, emergencyStop = false, ownerCodeReady = false } = {}) {
  return Number(pendingTasks) > 0 && zeroSpendConfirmed === true && emergencyStop === false && ownerCodeReady === true;
}
const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 15 * 60_000;
export const SPRINT_TASK_COMMANDS = Object.freeze({
  "test-suite": ["run", "test:ci"],
  "production-build": ["run", "build"],
  "glb-assets": ["exec", "scripts/generate-jungle-ludo-glbs.mjs"],
  "glb-integrity-tests": ["exec", "--test", "tests/unit/imageReliefGlb.test.js"],
  "pbr-material-safety-tests": ["exec", "--test", "tests/unit/materialSafety.test.js"],
  "security-policy-tests": ["exec", "--test", "tests/unit/httpPolicy.test.js", "tests/unit/gate.test.js"],
  "offline-queue-tests": ["exec", "--test", "tests/unit/offline3DResume.test.js", "tests/unit/offline3DQueuePersistence.test.js"],
  "blueprint-validation-tests": ["exec", "--test", "tests/unit/blueprintValidation.test.js"]
});

export function resolveSprintTaskCommand(taskType) {
  const command = SPRINT_TASK_COMMANDS[taskType];
  if (!command) return null;
  const [kind, ...args] = command;
  return {
    executable: kind === "run" ? "npm" : process.execPath,
    args: kind === "run" ? ["run", ...args] : args
  };
}
const iso = ms => new Date(ms).toISOString();
const clone = value => JSON.parse(JSON.stringify(value));
const DEFAULT_CHECKPOINT_URL = "https://raw.githubusercontent.com/polycarbindustries-ops/ai-3d-forg/titan-sprint-state/titan-sprint-bot-state.json";
const VALID_STATUSES = new Set(["stopped", "running", "paused", "completed"]);

function sanitizeCheckpointState(raw) {
  if (!raw || raw.version !== 1 || !VALID_STATUSES.has(raw.status)) return null;
  const timestamp = value => typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
  const pendingTasks = sanitizeQueue({ tasks: raw.pendingTasks });
  const completedTasks = (Array.isArray(raw.completedTasks) ? raw.completedTasks : [])
    .filter(item => item && typeof item.id === "string" && Object.hasOwn(SPRINT_TASK_COMMANDS, item.type))
    .slice(-500)
    .map(item => ({
      id: item.id.slice(0, 64), type: item.type,
      title: String(item.title || item.id).slice(0, 140),
      completedAt: timestamp(item.completedAt),
      ...(typeof item.result === "string" ? { result: item.result.slice(0, 240) } : {}),
      ...(typeof item.outcome === "string" ? { outcome: item.outcome.slice(0, 80) } : {}),
      ...(Number.isFinite(Number(item.attempts)) ? { attempts: Math.max(0, Math.min(10, Number(item.attempts))) } : {})
    }));
  let activeTask = null;
  if (raw.activeTask && typeof raw.activeTask.id === "string" && Object.hasOwn(SPRINT_TASK_COMMANDS, raw.activeTask.type)) {
    activeTask = {
      id: raw.activeTask.id.slice(0, 64), type: raw.activeTask.type,
      title: String(raw.activeTask.title || raw.activeTask.id).slice(0, 140),
      startedAt: timestamp(raw.activeTask.startedAt),
      attempt: Math.max(1, Math.min(11, Number(raw.activeTask.attempt) || 1))
    };
  }
  const lastError = raw.lastError && typeof raw.lastError === "object" ? {
    taskId: typeof raw.lastError.taskId === "string" ? raw.lastError.taskId.slice(0, 64) : null,
    code: String(raw.lastError.code || "REMOTE_CHECKPOINT_ERROR").slice(0, 80),
    message: redactDiagnosticMessage(raw.lastError.message || "Restored checkpoint contains an error."),
    at: timestamp(raw.lastError.at)
  } : null;
  return {
    version: 1, updatedAt: timestamp(raw.updatedAt), status: raw.status,
    startedAt: timestamp(raw.startedAt), completedTasks, activeTask,
    nextTask: pendingTasks.length ? clone(pendingTasks[0]) : null,
    pendingTasks, pausedAt: timestamp(raw.pausedAt), endedAt: timestamp(raw.endedAt),
    lastError
  };
}

export function sprintRetryDelayMs(attempt, { baseMs = RETRY_BASE_MS, maxMs = RETRY_MAX_MS, jitter = 0, random = Math.random } = {}) {
  const count = Math.max(0, Math.min(10, Number(attempt) || 0));
  const base = Math.min(maxMs, baseMs * (2 ** count));
  const spread = Math.max(0, Math.min(1, Number(jitter) || 0));
  return Math.max(0, Math.round(base * (1 - spread + 2 * spread * Math.max(0, Math.min(1, Number(random()) || 0)))));
}

export function sprintAccessGuard(req, env = process.env, gate) {
  if (typeof env.TITAN_ACCESS_CODE !== "string" || env.TITAN_ACCESS_CODE.trim().length < 16) {
    return { ok: false, status: 503, code: "ACCESS_CODE_NOT_CONFIGURED" };
  }
  if (!gate || typeof gate.authenticate !== "function") return { ok: false, status: 503, code: "ACCESS_GUARD_UNAVAILABLE" };
  const result = gate.authenticate(req);
  return result.ok ? { ok: true } : { ok: false, status: result.status, code: result.code };
}

function sanitizeQueue(value) {
  const rows = Array.isArray(value?.tasks) ? value.tasks : [];
  const seen = new Set();
  const tasks = [];
  for (const row of rows.slice(0, 100)) {
    if (!row || typeof row.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(row.id) ||
        !Object.hasOwn(SPRINT_TASK_COMMANDS, row.type) || seen.has(row.id)) continue;
    seen.add(row.id);
    tasks.push({ id: row.id, type: row.type, title: String(row.title || row.id).slice(0, 140), attempts: Math.max(0, Math.min(10, Number(row.attempts) || 0)), maxAttempts: Math.max(1, Math.min(5, Number(row.maxAttempts) || 3)), nextAttemptAt: Math.max(0, Number(row.nextAttemptAt) || 0) });
  }
  return tasks;
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return clone(fallback); }
}
async function atomicWrite(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = file + ".tmp";
  await fs.writeFile(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  await fs.rename(temp, file);
}

export function createSprintBot({
  env = process.env,
  queuePath = path.resolve("docs/sprint-queue.json"),
  statePath = path.resolve("data/titan-sprint-bot-state.json"),
  runner = defaultTaskRunner,
  now = () => Date.now(),
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancelSchedule = clearTimeout,
  canStart = () => env.TITAN_EMERGENCY_STOP !== "1",
  checkpointUrl = env.TITAN_SPRINT_CHECKPOINT_URL || DEFAULT_CHECKPOINT_URL,
  fetchImpl = globalThis.fetch
} = {}) {
  let state = null;
  let queue = [];
  let timer = null;
  let busy = false;
  let initialized = false;
  let persistChain = Promise.resolve();
  const ownerCodeReady = () => typeof env.TITAN_ACCESS_CODE === "string" && env.TITAN_ACCESS_CODE.trim().length >= 16;
  const persist = () => { state.pendingTasks = clone(queue); state.updatedAt = iso(now()); const snapshot = clone(state); persistChain = persistChain.then(() => atomicWrite(statePath, snapshot)); return persistChain; };
  const elapsed = () => {
    const accumulated = Math.max(0, Number(state?.accumulatedActiveMs) || 0);
    const live = state?.status === "running" && Number.isFinite(Date.parse(state?.activeStartedAt || "")) ? Math.max(0, now() - Date.parse(state.activeStartedAt)) : 0;
    return Math.min(state?.extensionActivated ? MAX_SPRINT_MS : SPRINT_MS, accumulated + live);
  };
  const view = () => ({
    success: true,
    status: state?.status || "stopped",
    startedAt: state?.startedAt || null,
    elapsedMinutes: Math.floor(elapsed() / 60_000),
    activeMinutesLabel: `${Math.floor(elapsed() / 60_000)} / ${state?.extensionActivated ? 960 : 720} min`,
    durationMinutes: state?.extensionActivated ? 960 : 720,
    cycleCount: Number(state?.cycleCount) || 0,
    completedTaskCount: (state?.completedTasks || []).length,
    statusBadge: state?.extensionActivated ? "EXTENDED" : state?.status === "running" ? "ACTIVE" : state?.status === "paused" ? "PAUSED" : state?.status === "completed" ? "BLOCKED" : "PAUSED",
    extensionActivated: Boolean(state?.extensionActivated),
    completedTasks: clone(state?.completedTasks || []),
    activeTask: state?.activeTask ? clone(state.activeTask) : null,
    nextTask: state?.nextTask ? clone(state.nextTask) : null,
    pausedAt: state?.pausedAt || null,
    endedAt: state?.endedAt || null,
    lastError: state?.lastError || null,
    persistence: env.SPRINT_STATE_PATH || env.RENDER_DISK_MOUNT_PATH ? "configured-state-path" : "local-filesystem-path-may-be-ephemeral",
    zeroSpendConfirmed: env.TITAN_ZERO_SPEND_CONFIRMED === "true",
    providerMicroTasksEnabled: false,
    workerMode: "allowlisted-local-deterministic",
    queueRemaining: queue.length
  });
  const scheduleNext = ms => {
    if (timer) cancelSchedule(timer);
    timer = schedule(() => { timer = null; void runNextTask(); }, Math.max(0, ms));
  };
  const refreshNext = () => { state.nextTask = queue.length ? clone(queue[0]) : null; };
  const finishIfExpired = async () => {
    if (elapsed() < (state.extensionActivated ? MAX_SPRINT_MS : SPRINT_MS)) return false;
    if (!state.extensionActivated && sprintExtensionGuard({ pendingTasks: queue.length, zeroSpendConfirmed: env.TITAN_ZERO_SPEND_CONFIRMED === "true", emergencyStop: !canStart(), ownerCodeReady: ownerCodeReady() })) {
      state.extensionActivated = true;
      refreshNext();
      await persist();
      return false;
    }
    state.status = "completed";
    state.endedAt = iso(now());
    state.activeTask = null;
    refreshNext();
    await persist();
    if (timer) cancelSchedule(timer);
    timer = null;
    return true;
  };
  async function runNextTask() {
    if (!initialized || busy || state.status !== "running") return view();
    if (env.TITAN_ZERO_SPEND_CONFIRMED !== "true" || !canStart() || !ownerCodeReady()) {
      state.status = "paused"; state.pausedAt = iso(now()); state.activeTask = null;
      const guardCode = !canStart() ? "EMERGENCY_STOP" : env.TITAN_ZERO_SPEND_CONFIRMED !== "true" ? "ZERO_SPEND_NOT_CONFIRMED" : "ACCESS_CODE_NOT_CONFIGURED";
      state.lastError = { taskId: null, code: guardCode, message: "Sprint paused by a safety gate.", at: iso(now()) };
      await persist(); return view();
    }
    if (await finishIfExpired()) return view();
    if (queue.length === 0) {
      state.status = "paused"; state.pausedAt = iso(now()); state.activeTask = null;
      state.lastError = { taskId: null, code: "SPRINT_QUEUE_EMPTY", message: "No eligible sprint tasks remain. Add allowlisted tasks to docs/sprint-queue.json.", at: iso(now()) };
      await persist(); return view();
    }
    const dueIndex = queue.findIndex(task => !task.nextAttemptAt || task.nextAttemptAt <= now());
    if (dueIndex < 0) {
      refreshNext();
      await persist();
      const earliestRetry = Math.min(...queue.map(task => task.nextAttemptAt || now()));
      scheduleNext(Math.max(1000, earliestRetry - now()));
      return view();
    }
    const [task] = queue.splice(dueIndex, 1);
    state.cycleCount = (Number(state.cycleCount) || 0) + 1;
    busy = true;
    state.activeTask = { id: task.id, type: task.type, title: task.title, startedAt: iso(now()), attempt: task.attempts + 1 };
    refreshNext();
    await persist();
    try {
      const result = await runner(task, { cwd: process.cwd(), env });
      state.completedTasks.push({ id: task.id, type: task.type, title: task.title, completedAt: iso(now()), durationMs: Math.max(0, now() - Date.parse(state.activeTask.startedAt)), result: String(result?.summary || "completed").slice(0, 240) });
      state.completedTasks = state.completedTasks.slice(-500);
      queue.push({ ...task, attempts: 0, nextAttemptAt: now() + 5 * 60_000 });
      state.activeTask = null;
      state.lastError = null;
    } catch (error) {
      const attempts = task.attempts + 1;
      const retryable = attempts < task.maxAttempts;
      const delay = sprintRetryDelayMs(attempts);
      state.lastError = { taskId: task.id, code: String(error?.code || "TASK_FAILED").slice(0, 80), message: redactDiagnosticMessage([error?.message, error?.stderr].filter(Boolean).join(String.fromCharCode(10)), [env.TITAN_ACCESS_CODE, env.HF_TOKEN, ...Object.entries(env).filter(([key]) => /(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN|SECRET|PASSWORD)$/i.test(key)).map(([, value]) => value)]), at: iso(now()) };
      state.activeTask = null;
      if (retryable) queue.push({ ...task, attempts, nextAttemptAt: now() + delay });
      else { state.completedTasks.push({ id: task.id, type: task.type, title: task.title, completedAt: iso(now()), outcome: "blocked-after-retries", attempts }); state.completedTasks = state.completedTasks.slice(-500); }
    } finally {
      busy = false;
      refreshNext();
      await persist();
    }
    if (state.status === "running" && queue.length) scheduleNext(1000);
    else if (state.status === "running") { state.status = "paused"; state.pausedAt = iso(now()); state.lastError ||= { taskId: null, code: "SPRINT_QUEUE_EMPTY", message: "No remaining sprint tasks.", at: iso(now()) }; await persist(); }
    return view();
  }

  async function init() {
    if (initialized) return view();
    const loadedQueue = await readJson(queuePath, { tasks: [] });
    queue = sanitizeQueue(loadedQueue);
    let saved = await readJson(statePath, null);
    try {
      if (typeof fetchImpl === "function" && typeof checkpointUrl === "string" && checkpointUrl.startsWith("https://")) {
        const response = await fetchImpl(checkpointUrl, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
        if (response.ok) {
          const document = await response.json();
          const remote = document?.schemaVersion === 1 ? sanitizeCheckpointState(document?.checkpoint) : null;
          const localTime = Date.parse(saved?.updatedAt || "") || 0;
          const remoteTime = Date.parse(remote?.updatedAt || "") || 0;
          if (remote && remoteTime > localTime) saved = remote;
        } else if (response.status !== 404) {
          console.warn("[sprint-bot] remote checkpoint unavailable:", response.status);
        }
      }
    } catch (error) {
      console.warn("[sprint-bot] remote checkpoint restore skipped:", String(error?.message || "fetch failed").slice(0, 160));
    }
    const current = now();
    state = saved && saved.version === 1 ? saved : {
      version: 1, status: "stopped", startedAt: null, accumulatedActiveMs: 0, activeStartedAt: null, extensionActivated: false, cycleCount: 0, completedTasks: [],
      activeTask: null, nextTask: null, pausedAt: null, endedAt: null, lastError: null
    };
    if (!Array.isArray(state.completedTasks)) state.completedTasks = [];
    state.accumulatedActiveMs = Math.max(0, Number(state.accumulatedActiveMs) || 0);
    state.activeStartedAt = typeof state.activeStartedAt === "string" ? state.activeStartedAt : null;
    state.extensionActivated = Boolean(state.extensionActivated);
    state.cycleCount = Math.max(0, Number(state.cycleCount) || 0);
    if (state.status === "running" && !state.activeStartedAt) state.activeStartedAt = state.startedAt || iso(current);
    if (Array.isArray(saved?.pendingTasks)) queue = sanitizeQueue({ tasks: [...saved.pendingTasks, ...queue] });
    if (state.activeTask?.id) {
      const interrupted = sanitizeQueue({ tasks: [{ ...state.activeTask, attempts: Math.max(0, Number(state.activeTask.attempt || 1) - 1) }] })[0];
      if (interrupted && !state.completedTasks.some(item => item.id === interrupted.id)) queue.unshift(interrupted);
      state.activeTask = null;
    }
    if (state.status === "running" && state.startedAt && current - Date.parse(state.startedAt) >= SPRINT_MS) {
      state.status = "completed"; state.endedAt = iso(current);
    }
    refreshNext();
    initialized = true;
    await persist();
    if (env.TITAN_ZERO_SPEND_CONFIRMED === "true" && typeof env.TITAN_ACCESS_CODE === "string" && env.TITAN_ACCESS_CODE.trim().length >= 16 && canStart() && state.status === "stopped" && !state.startedAt) {
      await start();
    } else if (state.status === "running") {
      if (!ownerCodeReady()) {
        state.status = "paused";
        state.pausedAt = iso(current);
        state.lastError = { taskId: null, code: "ACCESS_CODE_NOT_CONFIGURED", message: "Restored sprint remains paused until the owner access code is configured.", at: iso(current) };
        await persist();
      } else {
        scheduleNext(0);
      }
    }
    return view();
  }

  async function start({ restart = false } = {}) {
    if (!initialized) await init();
    if (!canStart()) throw Object.assign(new Error("Emergency Stop is enabled; sprint cannot start."), { status: 503, code: "EMERGENCY_STOP" });
    if (env.TITAN_ZERO_SPEND_CONFIRMED !== "true") throw Object.assign(new Error("Zero-spend confirmation is not enabled; sprint cannot start."), { status: 423, code: "ZERO_SPEND_NOT_CONFIRMED" });
    if (typeof env.TITAN_ACCESS_CODE !== "string" || env.TITAN_ACCESS_CODE.trim().length < 16) throw Object.assign(new Error("TITAN_ACCESS_CODE is not configured with the required minimum length."), { status: 503, code: "ACCESS_CODE_NOT_CONFIGURED" });
    if (restart) {
      if (queue.length === 0) throw Object.assign(new Error("Cannot restart a fresh sprint window without pending allowlisted tasks."), { status: 409, code: "SPRINT_QUEUE_EMPTY" });
      state.accumulatedActiveMs = 0;
      state.activeStartedAt = null;
      state.extensionActivated = false;
      state.startedAt = iso(now());
      state.endedAt = null;
      state.pausedAt = null;
      state.lastError = null;
    } else if (state.status === "running") return view();
    if (state.status === "completed" && queue.length === 0) throw Object.assign(new Error("The 12-hour sprint has already reached its time cap and has no pending recovery tasks."), { status: 409, code: "SPRINT_TIME_CAP_REACHED" });
    // A guarded recovery after the old 12-hour window starts a fresh clock;
    // completed-task history is retained and pending tasks are not discarded.
    if (elapsed() >= (state.extensionActivated ? MAX_SPRINT_MS : SPRINT_MS)) {
      if (queue.length === 0 || !sprintExtensionGuard({ pendingTasks: queue.length, zeroSpendConfirmed: env.TITAN_ZERO_SPEND_CONFIRMED === "true", emergencyStop: !canStart(), ownerCodeReady: ownerCodeReady() })) throw Object.assign(new Error("The guarded sprint time cap has been reached."), { status: 409, code: "SPRINT_TIME_CAP_REACHED" });
      state.extensionActivated = true;
    }
    if (!state.startedAt) state.startedAt = iso(now());
    state.activeStartedAt = iso(now());
    state.status = "running"; state.pausedAt = null; state.endedAt = null; refreshNext();
    await persist();
    scheduleNext(0);
    return view();
  }
  async function pause() {
    if (!initialized) await init();
    if (state.status === "running") {
      state.accumulatedActiveMs = Math.max(0, Number(state.accumulatedActiveMs) || 0) + Math.max(0, now() - (Date.parse(state.activeStartedAt || "") || now()));
      state.activeStartedAt = null;
      state.status = "paused"; state.pausedAt = iso(now());
      if (timer) cancelSchedule(timer); timer = null;
      await persist();
    }
    return view();
  }
  async function nextStep() {
    if (!initialized) await init();
    if (timer) cancelSchedule(timer); timer = null;
    if (state.status === "paused") throw Object.assign(new Error("Sprint is paused. Resume it before running the next task."), { status: 409, code: "SPRINT_PAUSED" });
    if (state.status === "stopped") await start();
    if (state.status === "running") return runNextTask();
    return view();
  }
  async function resume() { return start(); }
  async function requeueBlockedTasks(taskIds) {
    if (!initialized) await init();
    if (!canStart()) throw Object.assign(new Error("Emergency Stop is enabled; task recovery is blocked."), { status: 503, code: "EMERGENCY_STOP" });
    if (env.TITAN_ZERO_SPEND_CONFIRMED !== "true") throw Object.assign(new Error("Zero-spend confirmation is not enabled; task recovery is blocked."), { status: 423, code: "ZERO_SPEND_NOT_CONFIRMED" });
    if (state.status === "running") throw Object.assign(new Error("Pause the sprint before recovering blocked tasks."), { status: 409, code: "SPRINT_MUST_BE_PAUSED" });
    if (!Array.isArray(taskIds) || taskIds.length < 1 || taskIds.length > 6) throw Object.assign(new Error("Provide between one and six blocked task IDs."), { status: 400, code: "INVALID_RECOVERY_TASKS" });
    const uniqueIds = [...new Set(taskIds)];
    if (uniqueIds.length !== taskIds.length) throw Object.assign(new Error("Duplicate recovery task IDs are not allowed."), { status: 400, code: "DUPLICATE_RECOVERY_TASK" });
    const blocked = new Map(state.completedTasks.filter(item => item.outcome === "blocked-after-retries").map(item => [item.id, item]));
    const recovered = [];
    for (const id of uniqueIds) {
      const prior = blocked.get(id);
      if (!prior || !Object.hasOwn(SPRINT_TASK_COMMANDS, prior.type)) {
        throw Object.assign(new Error("Recovery task is not blocked or is not allowlisted: " + String(id).slice(0, 64)), { status: 409, code: "RECOVERY_TASK_NOT_ELIGIBLE" });
      }
      // Replace any stale configured/persisted copy so recovery always resets retries.
      const queuedIndex = queue.findIndex(item => item.id === id);
      if (queuedIndex >= 0) queue.splice(queuedIndex, 1);
      recovered.push({ id: prior.id, type: prior.type, title: prior.title, attempts: 0, maxAttempts: 3, nextAttemptAt: 0 });
    }
    queue.push(...recovered);
    state.status = "paused";
    state.pausedAt = iso(now());
    state.lastError = null;
    refreshNext();
    await persist();
    return { ...view(), recoveredTaskIds: recovered.map(task => task.id), recoveryQueued: true };
  }
  async function exportCheckpoint() {
    if (!initialized) await init();
    await persistChain;
    state.pendingTasks = clone(queue);
    const safe = sanitizeCheckpointState({ ...state, pendingTasks: queue });
    if (!safe) throw new Error("Sprint checkpoint failed local schema validation.");
    safe.completedTasks = safe.completedTasks.map(({ id, type, title, completedAt, outcome, attempts }) => ({
      id, type, title, completedAt,
      ...(outcome ? { outcome } : {}),
      ...(Number.isFinite(attempts) ? { attempts } : {})
    }));
    safe.lastError = safe.lastError ? { taskId: safe.lastError.taskId, code: safe.lastError.code, message: redactDiagnosticMessage(safe.lastError.message), at: safe.lastError.at } : null;
    return { schemaVersion: 1, checkpoint: safe };
  }
  return { init, start, pause, resume, nextStep, requeueBlockedTasks, exportCheckpoint, status: async () => { if (!initialized) await init(); return view(); } };
}

export async function defaultTaskRunner(task, { cwd = process.cwd(), env = process.env } = {}) {
  const command = resolveSprintTaskCommand(task.type);
  if (!command) throw Object.assign(new Error("Task type is not allowlisted."), { code: "TASK_TYPE_BLOCKED" });
  const { executable, args } = command;
  const { stdout = "", stderr = "" } = await execFileAsync(executable, args, {
    cwd, env: { ...env },
    timeout: 8 * 60_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true
  });
  return { summary: (stdout + stderr).trim().split("\n").slice(-1)[0] || "command passed" };
}

export const SPRINT_BOT_LIMITS = Object.freeze({ durationMinutes: 720, maxQueueTasks: 100, retryBaseMs: RETRY_BASE_MS, retryMaxMs: RETRY_MAX_MS });
