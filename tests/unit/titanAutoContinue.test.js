import test from "node:test";
import assert from "node:assert/strict";
import { chooseTaskAction, classifyRun, retryDelayMs } from "../../scripts/titan-auto-continue.js";

test("missing workflow dispatches without waiting", () => {
  assert.equal(chooseTaskAction({ run: null }).action, "dispatch");
});

test("active workflow is pending and non-blocking", () => {
  assert.equal(classifyRun({ status: "in_progress" }), "pending");
  assert.equal(chooseTaskAction({ run: { status: "in_progress" } }).action, "pending");
});

test("successful workflow is verified", () => {
  assert.equal(chooseTaskAction({ run: { status: "completed", conclusion: "success" } }).action, "verified");
});

test("failed workflow retries only within the bounded budget", () => {
  const old = new Date(Date.now() - 10 * 60_000).toISOString();
  assert.equal(chooseTaskAction({
    run: { status: "completed", conclusion: "failure", run_attempt: 1, updated_at: old }
  }).action, "retry_failed_jobs");
  assert.equal(chooseTaskAction({
    run: { status: "completed", conclusion: "failure", run_attempt: 2, updated_at: old }
  }).action, "blocked");
});

test("backoff is bounded and increases by configured step", () => {
  assert.equal(retryDelayMs(1, [5, 15]), 300_000);
  assert.equal(retryDelayMs(2, [5, 15]), 900_000);
  assert.equal(retryDelayMs(9, [5, 15]), 900_000);
});
