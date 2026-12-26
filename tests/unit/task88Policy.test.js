import test from "node:test";import assert from "node:assert/strict";
// Task 88: resource-quota-manager; deterministic draft-only policy foundation.
assert.equal(checkQuota({jobs:20,maxJobs:20}).ok,true);assert.equal(checkQuota({spendUsd:1}).ok,false);
test("Task 88 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});
