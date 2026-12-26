import test from "node:test";import assert from "node:assert/strict";
import { checkQuota } from "../../server/agent/task88Policy.js";
// Task 88: resource-quota-manager; deterministic draft-only policy foundation.
assert.equal(checkQuota({jobs:20,maxJobs:20}).ok,true);assert.equal(checkQuota({spendUsd:1}).ok,false);
test("Task 88 policy rejects invalid boundary inputs",()=>{ assert.equal(checkQuota({spendUsd:1}).ok,false); });
