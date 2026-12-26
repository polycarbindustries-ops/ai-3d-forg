import test from "node:test";import assert from "node:assert/strict";
import { authorizeCapability } from "../../server/agent/task86Policy.js";
// Task 86: tool-capability-registry; deterministic draft-only policy foundation.
assert.equal(authorizeCapability({capability:'run-unit-tests',granted:['run-unit-tests']}).ok,true);assert.equal(authorizeCapability({capability:'deploy',granted:['deploy']}).ok,false);
test("Task 86 blocks privileged capabilities even when requested",()=>{ assert.equal(authorizeCapability({capability:'deploy',granted:['deploy']}).ok,false); });
