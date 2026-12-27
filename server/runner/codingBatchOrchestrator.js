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
  if (result.status === "TESTS_PASSED_REVIEW_REQUIRED" && result.tests?.passed === true) return "REVIEW_REQUIRED";
  if (result.status === "TESTS_NOT_RUN_REVIEW_REQUIRED" || result.tests?.status === "NOT_RUN") return "BLOCKED";
  if (result.status === "TESTS_FAILED_REVIEW_REQUIRED" || result.tests?.status === "FAILED" || result.tests?.status === "TIMEOUT") return "FAILED";
  return "BLOCKED";
}

/**
 * Executes at most 100 independent coding tasks with bounded concurrency.
 * A green result means automated tests passed and human review is still required.
 * Failed attempts are disposed before retry; the final failed/blocked workspace
 * is retained for inspection. No commits, merges, deployments or external actions.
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
  const results = new Array(tasks.length);
  let cursor = 0;

  async function executeOne(task, index) {
    let lastResult = null;
    let lastError = null;
    let finalStatus = "BLOCKED";
    let attempts = 0;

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
        await runtime.dispose(lastResult);
        lastResult = null;
      }
    }

    const record = {
      id: task.id,
      title: task.title,
      status: finalStatus,
      attempts,
      workspacePath: lastResult?.workspacePath ?? null,
      error: lastError,
      tests: lastResult?.tests ?? null,
      reviewRequired: finalStatus === "REVIEW_REQUIRED",
      committed: false,
      merged: false,
      deployed: false
    };
    results[index] = record;
    await onUpdate({ ...record });
  }

  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= tasks.length) return;
      await executeOne(tasks[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
  const summary = {
    total: results.length,
    reviewRequired: results.filter(r => r.status === "REVIEW_REQUIRED").length,
    failed: results.filter(r => r.status === "FAILED").length,
    blocked: results.filter(r => r.status === "BLOCKED").length,
    maxConcurrency: Math.min(concurrency, tasks.length),
    maxAttempts
  };
  return { results, summary };
}
