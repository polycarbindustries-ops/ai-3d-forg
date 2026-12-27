import test from "node:test";
import assert from "node:assert/strict";
import { approvedHandlers, registeredHandlerNames } from "../../server/runner/handlers.js";

test("only fixed, allowlisted handlers are registered", () => {
  assert.deepEqual(registeredHandlerNames(), ["repo.unit-tests", "repo.build", "repo.runner-tests"]);
  assert.equal(Object.hasOwn(approvedHandlers, "shell"), false);
});

test("runner validation handler executes the existing secure runner tests", async () => {
  const result = await approvedHandlers["repo.runner-tests"]();
  assert.equal(result.passed, true, result.evidence?.stderrTail ?? result.evidence?.stdoutTail);
  assert.equal(result.evidence.exitCode, 0);
});

test("test handler discovers repository test files without shell expansion", async () => {
  const result = await approvedHandlers["repo.unit-tests"]();
  assert.equal(result.passed, true, result.evidence?.stderrTail ?? result.evidence?.stdoutTail);
  assert.match(result.summary, /Unit tests \(\d+ files\)/);
});
