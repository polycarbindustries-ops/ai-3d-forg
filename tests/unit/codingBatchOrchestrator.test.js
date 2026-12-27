import test from "node:test";
import assert from "node:assert/strict";
import { executeCodingBatch } from "../../server/runner/codingBatchOrchestrator.js";

const sha = "a".repeat(40);
const task = id => ({ id, title: "Task " + id, baseCommit: sha });

test("executes a batch with bounded concurrency and records review-required successes", async () => {
  let active = 0;
  let peak = 0;
  const runtime = {
    async execute(input) {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 3));
      active -= 1;
      return { status: "TESTS_PASSED_REVIEW_REQUIRED", workspacePath: "/tmp/task-" + input.id, tests: { passed: true, status: "PASSED" } };
    },
    async dispose() {}
  };
  const batch = await executeCodingBatch({ tasks: Array.from({ length: 25 }, (_, i) => task(i + 1)), runtime, concurrency: 4 });
  assert.equal(batch.summary.total, 25);
  assert.equal(batch.summary.reviewRequired, 25);
  assert.equal(peak, 4);
  assert.ok(batch.results.every(result => result.committed === false && result.reviewRequired));
});

test("retries failed tests up to the configured limit and disposes superseded workspaces", async () => {
  const disposed = [];
  let calls = 0;
  const runtime = {
    async execute(input) {
      calls += 1;
      if (calls < 3) return { status: "TESTS_FAILED_REVIEW_REQUIRED", workspacePath: "/tmp/task-" + input.id + "-" + calls, tests: { status: "FAILED", passed: false } };
      return { status: "TESTS_PASSED_REVIEW_REQUIRED", workspacePath: "/tmp/task-" + input.id + "-3", tests: { status: "PASSED", passed: true } };
    },
    async dispose(result) { disposed.push(result.workspacePath); }
  };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, concurrency: 1, maxAttempts: 3 });
  assert.equal(calls, 3);
  assert.deepEqual(disposed, ["/tmp/task-1-1", "/tmp/task-1-2"]);
  assert.equal(batch.results[0].status, "REVIEW_REQUIRED");
  assert.equal(batch.results[0].attempts, 3);
});

test("does not retry when tests were not run and marks the task blocked", async () => {
  let calls = 0;
  const runtime = {
    async execute() { calls += 1; return { status: "TESTS_NOT_RUN_REVIEW_REQUIRED", tests: { status: "NOT_RUN", passed: false } }; },
    async dispose() {}
  };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, concurrency: 1, maxAttempts: 3 });
  assert.equal(calls, 1);
  assert.equal(batch.results[0].status, "BLOCKED");
});

test("retains final failed workspace after retry exhaustion", async () => {
  let calls = 0;
  const disposed = [];
  const runtime = {
    async execute(input) { calls += 1; return { status: "TESTS_FAILED_REVIEW_REQUIRED", workspacePath: "/tmp/final", tests: { status: "FAILED", passed: false } }; },
    async dispose(result) { disposed.push(result.workspacePath); }
  };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, concurrency: 1, maxAttempts: 2 });
  assert.equal(calls, 2);
  assert.deepEqual(disposed, ["/tmp/final"]);
  assert.equal(batch.results[0].status, "FAILED");
  assert.equal(batch.results[0].workspacePath, "/tmp/final");
});

test("rejects batches over 100 tasks and unsafe concurrency or duplicate ids", async () => {
  const runtime = { async execute() {}, async dispose() {} };
  await assert.rejects(() => executeCodingBatch({ tasks: Array.from({ length: 101 }, (_, i) => task(i + 1)), runtime }), /1 and 100/);
  await assert.rejects(() => executeCodingBatch({ tasks: [task(1)], runtime, concurrency: 11 }), /1 and 10/);
  await assert.rejects(() => executeCodingBatch({ tasks: [task(1), task(1)], runtime }), /unique/);
});
