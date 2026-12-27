import { createCodingBatchPlan } from "./codingBatchPlan.js";

const MAX_BATCH_SIZE = 100;
const MAX_CONCURRENCY = 10;
const MAX_ATTEMPTS = 3;
const SHA = /^[a-f0-9]{40}$/i;

function validateBatch(tasks, runtime, concurrency, maxAttempts) {
  if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > MAX_BATCH_SIZE) {
    throw new Error("Batch must contain between 1 and 100 tasks");
  }
  if (!runtime || typeof runtime.execute !== "function" || typeof runtime.dispose !== "function") {
    throw new Error("A coding runtime with execute and dispose methods is required");
  }
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY) {
    throw new Error("Concurrency must be between 1 and 10");
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > MAX_ATTEMPTS) {
    throw new Error("maxAttempts must be between 1 and 3");
  }
  const ids = new Set();
  for (const task of tasks) {
    if (!task || !Number.isSafeInteger(task.id) || task.id < 1 || ids.has(task.id)) {
      throw new Error("Every task needs a unique positive integer id");
    }
    if (typeof task.title !== "string" || !task.title.trim() || typeof task.baseCommit !== "string" || !SHA.test(task.baseCommit)) {
      throw new Error("Every task needs a title and a full 40-character base commit SHA");
    }
    ids.add(task.id);
  }
}

function classify(result) {
  if (!result || typeof result !== "object") return "BLOCKED";
  if (result.status === "TESTS_PASSED_REVIEW_REQUIRED" && result.tests?.passed === true && result.tests?.status === "PASSED") return "REVIEW_REQUIRED";
  if (result.status === "TESTS_NOT_RUN_REVIEW_REQUIRED" || result.tests?.status === "NOT_RUN") return "BLOCKED";
  if (result.status === "TESTS_FAILED_REVIEW_REQUIRED" || result.tests?.status === "FAILED" || result.tests?.status === "TIMEOUT") return "FAILED";
  return "BLOCKED";
}

async function disposeSafely(runtime, result) {
  if (!result) return null;
  try {
    await runtime.dispose(result);
    return null;
  } catch (error) {
    return String(error?.message ?? error).slice(0, 1000);
  }
}

/**
 * Executes up to 100 dependency-aware coding tasks in deterministic waves.
 * Dependencies proceed only after prerequisite tests pass. Failed, blocked, or
 * dependency-blocked tasks never unlock downstream work. A passing task remains
 * REVIEW_REQUIRED; no commit, merge, deployment, or external action is performed.
 */
export async function executeCodingBatch({
  tasks,
  runtime,
  concurrency = 10,
  maxAttempts = 3,
  onUpdate = async () => {}
}) {
  validateBatch(tasks, runtime, concurrency, maxAttempts);
  if (typeof onUpdate !== "function") throw new Error("onUpdate must be a function");

  const plan = createCodingBatchPlan({ tasks, concurrency });
  const byId = new Map(tasks.map(task => [task.id, task]));
  const resultsById = new Map();
  const updates = [];
  const resultOrder = new Map(tasks.map((task, index) => [task.id, index]));

  async function publish(record) {
    try {
      await onUpdate({ ...record, dependsOn: [...record.dependsOn] });
    } catch (error) {
      updates.push({ taskId: record.id, error: String(error?.message ?? error).slice(0, 1000) });
    }
  }

  async function executeOne(task, waveIndex) {
    let lastResult = null;
    let lastError = null;
    let finalStatus = "BLOCKED";
    let attempts = 0;
    let cleanupError = null;

    while (attempts < maxAttempts) {
      attempts += 1;
      try {
        lastResult = await runtime.execute(task);
        lastError = null;
        finalStatus = classify(lastResult);
      } catch (error) {
        lastError = String(error?.message ?? error).slice(0, 1000);
        finalStatus = "FAILED";
      }

      if (finalStatus === "REVIEW_REQUIRED" || finalStatus === "BLOCKED") break;
      if (attempts < maxAttempts && lastResult) {
        cleanupError = await disposeSafely(runtime, lastResult);
        lastResult = null;
      }
    }

    const record = {
      id: task.id,
      title: task.title,
      status: finalStatus,
      attempts,
      wave: waveIndex + 1,
      dependsOn: [...(task.dependsOn ?? [])].sort((a, b) => a - b),
      workspacePath: lastResult?.workspacePath ?? null,
      error: lastError,
      cleanupError,
      tests: lastResult?.tests ?? null,
      reviewRequired: finalStatus === "REVIEW_REQUIRED",
      committed: false,
      merged: false,
      deployed: false
    };
    resultsById.set(task.id, record);
    await publish(record);
  }

  for (let waveIndex = 0; waveIndex < plan.waves.length; waveIndex += 1) {
    const wave = plan.waves[waveIndex];
    const ready = [];
    for (const planned of wave) {
      const task = byId.get(planned.id);
      const failedDependencies = planned.dependsOn.filter(id => resultsById.get(id)?.status !== "REVIEW_REQUIRED");
      if (failedDependencies.length) {
        const record = {
          id: task.id,
          title: task.title,
          status: "DEPENDENCY_BLOCKED",
          attempts: 0,
          wave: waveIndex + 1,
          dependsOn: [...planned.dependsOn],
          blockedBy: failedDependencies,
          workspacePath: null,
          error: "Prerequisite tasks did not pass tests",
          cleanupError: null,
          tests: null,
          reviewRequired: false,
          committed: false,
          merged: false,
          deployed: false
        };
        resultsById.set(task.id, record);
        await publish(record);
      } else {
        ready.push(task);
      }
    }
    await Promise.all(ready.map(task => executeOne(task, waveIndex)));
  }

  const results = [...resultsById.values()].sort((a, b) => resultOrder.get(a.id) - resultOrder.get(b.id));
  const summary = {
    total: results.length,
    reviewRequired: results.filter(r => r.status === "REVIEW_REQUIRED").length,
    failed: results.filter(r => r.status === "FAILED").length,
    blocked: results.filter(r => r.status === "BLOCKED" || r.status === "DEPENDENCY_BLOCKED").length,
    dependencyBlocked: results.filter(r => r.status === "DEPENDENCY_BLOCKED").length,
    maxConcurrency: Math.min(concurrency, tasks.length),
    maxAttempts,
    waveCount: plan.waveCount,
    planHash: plan.planHash,
    updateErrors: updates.length
  };
  return { results, summary, plan: { planHash: plan.planHash, waveCount: plan.waveCount } };
}
