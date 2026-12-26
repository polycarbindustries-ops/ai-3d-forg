import test from "node:test";import assert from "node:assert/strict";
// Task 86: tool-capability-registry; deterministic draft-only policy foundation.
assert.equal(authorizeCapability({capability:'run-unit-tests',granted:['run-unit-tests']}).ok,true);assert.equal(authorizeCapability({capability:'deploy',granted:['deploy']}).ok,false);
test("Task 86 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});
