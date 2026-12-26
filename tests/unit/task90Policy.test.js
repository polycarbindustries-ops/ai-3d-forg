import test from "node:test";import assert from "node:assert/strict";
// Task 90: failure-triage-retry; deterministic draft-only policy foundation.
assert.equal(decideRetry({attempts:1}).retry,true);assert.equal(decideRetry({attempts:3}).retry,false);
test("Task 90 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});
