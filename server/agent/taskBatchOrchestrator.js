const MAX_BATCH_SIZE = 20;
const MAX_PARALLEL = 20;
const MAX_ATTEMPTS = 3;
const FORBIDDEN_ACTIONS = new Set(["deploy", "merge-main", "production-migration", "change-production-secret", "paid-spend", "change-account-permissions"]);

export function createTaskBatch({ tasks = [], parallelism = 20, maxAttempts = 3, spendUsd = 0, mode = "draft" } = {}) {
  if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > MAX_BATCH_SIZE) throw new TypeError("batch-must-contain-1-to-20-tasks");
  if (!Number.isInteger(parallelism) || parallelism < 1 || parallelism > MAX_PARALLEL) throw new RangeError("parallelism-out-of-range");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > MAX_ATTEMPTS) throw new RangeError("attempt-limit-out-of-range");
  if (spendUsd !== 0) throw new Error("paid-spend-disabled");
  if (mode !== "draft") throw new Error("draft-mode-only");
  const ids = new Set();
  const normalized = tasks.map(task => {
    if (!task || typeof task.id !== "string" || !/^task-(?:7[4-9]|8[0-9]|9[0-3])$/.test(task.id)) throw new TypeError("invalid-task-id");
    if (ids.has(task.id)) throw new Error("duplicate-task-id");
    ids.add(task.id);
    if (typeof task.branch !== "string" || !/^titan-v50\/task-\d{2}-[a-z0-9-]+$/.test(task.branch)) throw new TypeError("invalid-task-branch");
    const actions = Array.isArray(task.actions) ? task.actions : [];
    if (actions.some(action => FORBIDDEN_ACTIONS.has(action))) throw new Error("forbidden-task-action");
    return Object.freeze({ id: task.id, branch: task.branch, actions: Object.freeze([...actions]), status: "queued", attempts: 0 });
  });
  return Object.freeze({
    id: "titan-v50-batch-" + normalized.map(task => task.id).join("-"),
    mode: "draft",
    spendUsd: 0,
    parallelism,
    maxAttempts,
    tasks: Object.freeze(normalized),
    emergencyStopRequired: true,
    ownerReviewRequired: true
  });
}

export function claimBatchWindow(batch, activeCount = 0) {
  if (!batch || batch.mode !== "draft" || batch.emergencyStopRequired !== true) throw new Error("invalid-or-unsafe-batch");
  if (!Number.isInteger(activeCount) || activeCount < 0) throw new RangeError("invalid-active-count");
  return Math.max(0, Math.min(batch.parallelism - activeCount, batch.tasks.filter(task => task.status === "queued").length));
}
