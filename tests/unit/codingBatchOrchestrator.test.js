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

const passed = id => ({
  status: "TESTS_PASSED_REVIEW_REQUIRED",
  workspacePath: "/tmp/task-" + id,
  tests: { passed: true, status: "PASSED" }
});
const failed = id => ({
  status: "TESTS_FAILED_REVIEW_REQUIRED",
  workspacePath: "/tmp/task-" + id,
  tests: { passed: false, status: "FAILED" }
});

test("20. waits for prerequisite wave before executing dependent task", async () => {
  const order = [];
  const runtime = {
    async execute(input) { order.push("start-" + input.id); await new Promise(r => setTimeout(r, 2)); order.push("end-" + input.id); return passed(input.id); },
    async dispose() {}
  };
  const batch = await executeCodingBatch({ tasks: [task(2), { ...task(1), dependsOn: [] }, { ...task(3), dependsOn: [2] }], runtime, concurrency: 10 });
  assert.ok(order.indexOf("end-2") < order.indexOf("start-3"));
  assert.equal(batch.summary.waveCount, 2);
});

test("21. blocks direct dependants when prerequisite tests fail", async () => {
  const calls = [];
  const runtime = { async execute(input) { calls.push(input.id); return input.id === 1 ? failed(1) : passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1), { ...task(2), dependsOn: [1] }], runtime, maxAttempts: 1 });
  assert.deepEqual(calls, [1]);
  assert.equal(batch.results.find(x => x.id === 2).status, "DEPENDENCY_BLOCKED");
});

test("22. propagates dependency blocks transitively", async () => {
  const runtime = { async execute(input) { return input.id === 1 ? failed(1) : passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1), { ...task(2), dependsOn: [1] }, { ...task(3), dependsOn: [2] }], runtime });
  assert.deepEqual(batch.results.map(x => x.status), ["FAILED", "DEPENDENCY_BLOCKED", "DEPENDENCY_BLOCKED"]);
  assert.equal(batch.summary.dependencyBlocked, 2);
});

test("23. runs independent tasks in the same wave concurrently", async () => {
  let active = 0; let peak = 0;
  const runtime = { async execute(input) { active++; peak = Math.max(peak, active); await new Promise(r => setTimeout(r, 5)); active--; return passed(input.id); }, async dispose() {} };
  await executeCodingBatch({ tasks: [task(1), task(2), task(3)], runtime, concurrency: 3 });
  assert.equal(peak, 3);
});

test("24. splits ready tasks into concurrency-bounded waves", async () => {
  const runtime = { async execute(input) { return passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: Array.from({ length: 21 }, (_, i) => task(i + 1)), runtime, concurrency: 10 });
  assert.deepEqual(batch.results.map(x => x.wave), [...Array(10).fill(1), ...Array(10).fill(2), 3]);
  assert.equal(batch.summary.waveCount, 3);
});

test("25. returns records in caller input order despite dependency ordering", async () => {
  const runtime = { async execute(input) { return passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [{ ...task(3), dependsOn: [2] }, task(1), { ...task(2), dependsOn: [1] }], runtime });
  assert.deepEqual(batch.results.map(x => x.id), [3, 1, 2]);
});

test("26. exposes a stable plan fingerprint", async () => {
  const runtime = { async execute(input) { return passed(input.id); }, async dispose() {} };
  const a = await executeCodingBatch({ tasks: [task(1), task(2)], runtime });
  const b = await executeCodingBatch({ tasks: [task(2), task(1)], runtime });
  assert.equal(a.summary.planHash, b.summary.planHash);
  assert.match(a.summary.planHash, /^[a-f0-9]{64}$/);
});

test("27. rejects a missing dependency before invoking runtime", async () => {
  let calls = 0;
  const runtime = { async execute() { calls++; return passed(1); }, async dispose() {} };
  await assert.rejects(() => executeCodingBatch({ tasks: [{ ...task(1), dependsOn: [99] }], runtime }), /missing dependency/);
  assert.equal(calls, 0);
});

test("28. rejects dependency cycles before invoking runtime", async () => {
  let calls = 0;
  const runtime = { async execute() { calls++; return passed(1); }, async dispose() {} };
  await assert.rejects(() => executeCodingBatch({ tasks: [{ ...task(1), dependsOn: [2] }, { ...task(2), dependsOn: [1] }], runtime }), /cycle/);
  assert.equal(calls, 0);
});

test("29. rejects duplicate dependency edges", async () => {
  const runtime = { async execute() { return passed(1); }, async dispose() {} };
  await assert.rejects(() => executeCodingBatch({ tasks: [task(1), { ...task(2), dependsOn: [1, 1] }], runtime }), /duplicated/);
});

test("30. caps observed parallel execution at requested concurrency", async () => {
  let active = 0; let peak = 0;
  const runtime = { async execute(input) { active++; peak = Math.max(peak, active); await new Promise(r => setTimeout(r, 2)); active--; return passed(input.id); }, async dispose() {} };
  await executeCodingBatch({ tasks: Array.from({ length: 18 }, (_, i) => task(i + 1)), runtime, concurrency: 4 });
  assert.equal(peak, 4);
});

test("31. retries failed test runs and disposes only superseded workspace", async () => {
  let calls = 0; const disposed = [];
  const runtime = { async execute(input) { calls++; return calls === 1 ? failed(input.id) : passed(input.id); }, async dispose(result) { disposed.push(result.workspacePath); } };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, maxAttempts: 2 });
  assert.equal(calls, 2);
  assert.deepEqual(disposed, ["/tmp/task-1"]);
  assert.equal(batch.results[0].status, "REVIEW_REQUIRED");
});

test("32. does not retry a blocked task with tests not run", async () => {
  let calls = 0;
  const runtime = { async execute() { calls++; return { status: "TESTS_NOT_RUN_REVIEW_REQUIRED", tests: { status: "NOT_RUN", passed: false } }; }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, maxAttempts: 3 });
  assert.equal(calls, 1);
  assert.equal(batch.results[0].status, "BLOCKED");
});

test("33. retries thrown runtime errors within the configured bound", async () => {
  let calls = 0;
  const runtime = { async execute(input) { calls++; if (calls < 3) throw new Error("temporary"); return passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, maxAttempts: 3 });
  assert.equal(calls, 3);
  assert.equal(batch.results[0].status, "REVIEW_REQUIRED");
  assert.equal(batch.results[0].attempts, 3);
});

test("34. retains final failed workspace for human review", async () => {
  let calls = 0; const disposed = [];
  const runtime = { async execute() { calls++; return failed(1); }, async dispose(result) { disposed.push(result.workspacePath); } };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, maxAttempts: 2 });
  assert.equal(calls, 2);
  assert.equal(batch.results[0].workspacePath, "/tmp/task-1");
  assert.equal(disposed.length, 1);
});

test("35. records cleanup failures without losing batch result", async () => {
  let calls = 0;
  const runtime = { async execute(input) { calls++; return calls === 1 ? failed(input.id) : passed(input.id); }, async dispose() { throw new Error("cleanup unavailable"); } };
  const batch = await executeCodingBatch({ tasks: [task(1)], runtime, maxAttempts: 2 });
  assert.equal(batch.results[0].status, "REVIEW_REQUIRED");
  assert.equal(batch.results[0].cleanupError, "cleanup unavailable");
});

test("36. isolates progress callback errors from task execution", async () => {
  const runtime = { async execute(input) { return passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1), task(2)], runtime, onUpdate() { throw new Error("observer down"); } });
  assert.equal(batch.summary.reviewRequired, 2);
  assert.equal(batch.summary.updateErrors, 2);
});

test("37. publishes dependency-blocked results to progress callback", async () => {
  const updates = [];
  const runtime = { async execute(input) { return failed(input.id); }, async dispose() {} };
  await executeCodingBatch({ tasks: [task(1), { ...task(2), dependsOn: [1] }], runtime, onUpdate(record) { updates.push(record); } });
  assert.equal(updates.find(x => x.id === 2).status, "DEPENDENCY_BLOCKED");
  assert.deepEqual(updates.find(x => x.id === 2).blockedBy, [1]);
});

test("38. summary counts failed, dependency-blocked and passed tasks distinctly", async () => {
  const runtime = { async execute(input) { return input.id === 1 ? failed(1) : passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1), { ...task(2), dependsOn: [1] }, task(3)], runtime });
  assert.deepEqual({ total: batch.summary.total, failed: batch.summary.failed, blocked: batch.summary.blocked, dependencyBlocked: batch.summary.dependencyBlocked, reviewRequired: batch.summary.reviewRequired }, { total: 3, failed: 1, blocked: 1, dependencyBlocked: 1, reviewRequired: 1 });
});

test("39. never commits, merges or deploys any task", async () => {
  const runtime = { async execute(input) { return passed(input.id); }, async dispose() {} };
  const batch = await executeCodingBatch({ tasks: [task(1), task(2)], runtime });
  assert.ok(batch.results.every(x => x.committed === false && x.merged === false && x.deployed === false));
});
