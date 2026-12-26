import test from "node:test";
import assert from "node:assert/strict";
import { createTaskBatch, claimBatchWindow } from "../../server/agent/taskBatchOrchestrator.js";

const tasks = Array.from({ length: 20 }, (_, i) => ({ id: "task-" + (74 + i), branch: "titan-v50/task-" + (74 + i) + "-bounded-work" }));

test("creates a bounded 20-task draft batch with zero spend", () => {
  const batch = createTaskBatch({ tasks });
  assert.equal(batch.tasks.length, 20);
  assert.equal(batch.parallelism, 20);
  assert.equal(batch.spendUsd, 0);
  assert.equal(batch.ownerReviewRequired, true);
});

test("limits claim window to configured parallelism and queued tasks", () => {
  const batch = createTaskBatch({ tasks, parallelism: 7 });
  assert.equal(claimBatchWindow(batch, 2), 5);
  assert.equal(claimBatchWindow(batch, 9), 0);
});

test("rejects duplicate tasks, paid spend, excess attempts and production mode", () => {
  assert.throws(() => createTaskBatch({ tasks: [tasks[0], tasks[0]] }), /duplicate/);
  assert.throws(() => createTaskBatch({ tasks, spendUsd: 0.01 }), /paid-spend/);
  assert.throws(() => createTaskBatch({ tasks, maxAttempts: 4 }), /attempt-limit/);
  assert.throws(() => createTaskBatch({ tasks, mode: "production" }), /draft-mode/);
});

test("rejects forbidden actions and batches larger than twenty", () => {
  assert.throws(() => createTaskBatch({ tasks: [{ ...tasks[0], actions: ["deploy"] }] }), /forbidden/);
  assert.throws(() => createTaskBatch({ tasks: [...tasks, { id: "task-74", branch: "titan-v50/task-74-x" }] }), /1-to-20/);
});

test("rejects parallelism outside the supported range", () => {
  assert.throws(() => createTaskBatch({ tasks, parallelism: 21 }), /parallelism/);
});
