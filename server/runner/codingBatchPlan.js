import { createHash } from "node:crypto";

const MAX_TASKS = 100;
const MAX_CONCURRENCY = 10;
const COMMIT_SHA = /^[a-f0-9]{40}$/i;

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

/**
 * Builds a deterministic, reviewable execution plan for up to 100 tasks.
 * Dependencies must be in this plan; external dependencies are rejected rather
 * than assumed complete. Each wave contains only tasks whose dependencies have
 * completed in earlier waves. This function never executes code.
 */
export function createCodingBatchPlan({ tasks, concurrency = 10 }) {
  if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > MAX_TASKS) {
    throw new Error("Plan must contain between 1 and 100 tasks");
  }
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY) {
    throw new Error("Concurrency must be an integer between 1 and 10");
  }

  const byId = new Map();
  for (const input of tasks) {
    if (!input || !Number.isSafeInteger(input.id) || input.id < 1 || byId.has(input.id)) {
      throw new Error("Task IDs must be unique positive safe integers");
    }
    if (typeof input.title !== "string" || !input.title.trim() || input.title.length > 240) {
      throw new Error("Each task needs a non-empty title of at most 240 characters");
    }
    if (typeof input.baseCommit !== "string" || !COMMIT_SHA.test(input.baseCommit)) {
      throw new Error("Each task needs an exact 40-character base commit SHA");
    }
    const dependsOn = input.dependsOn ?? [];
    if (!Array.isArray(dependsOn) || dependsOn.some(id => !Number.isSafeInteger(id) || id < 1)) {
      throw new Error("dependsOn must contain positive integer task IDs");
    }
    if (new Set(dependsOn).size !== dependsOn.length || dependsOn.includes(input.id)) {
      throw new Error("Dependencies cannot be duplicated or self-referential");
    }
    byId.set(input.id, {
      id: input.id,
      title: input.title.trim(),
      baseCommit: input.baseCommit.toLowerCase(),
      dependsOn: [...dependsOn].sort((a, b) => a - b)
    });
  }

  for (const task of byId.values()) {
    for (const dependency of task.dependsOn) {
      if (!byId.has(dependency)) throw new Error("Task " + task.id + " references missing dependency " + dependency);
    }
  }

  const remaining = new Set(byId.keys());
  const completed = new Set();
  const waves = [];
  while (remaining.size) {
    const ready = [...remaining]
      .map(id => byId.get(id))
      .filter(task => task.dependsOn.every(id => completed.has(id)))
      .sort((a, b) => a.id - b.id);
    if (!ready.length) throw new Error("Dependency cycle detected in coding batch");
    for (let i = 0; i < ready.length; i += concurrency) {
      const wave = ready.slice(i, i + concurrency).map(task => ({ ...task, dependsOn: [...task.dependsOn] }));
      waves.push(wave);
    }
    for (const task of ready) {
      remaining.delete(task.id);
      completed.add(task.id);
    }
  }

  const normalizedTasks = [...byId.values()].sort((a, b) => a.id - b.id);
  const canonical = JSON.stringify({ schemaVersion: 1, concurrency, tasks: normalizedTasks, waves });
  const planHash = createHash("sha256").update(canonical).digest("hex");
  return deepFreeze({
    schemaVersion: 1,
    planHash,
    taskCount: normalizedTasks.length,
    concurrency,
    waveCount: waves.length,
    tasks: normalizedTasks,
    waves
  });
}
