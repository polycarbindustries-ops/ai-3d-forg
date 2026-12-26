import test from "node:test";import assert from "node:assert/strict";
import { validateSandbox } from "../../server/agent/task87Policy.js";
// Task 87: sandbox-execution-policy; deterministic draft-only policy foundation.
assert.equal(validateSandbox().ok,true);assert.equal(validateSandbox({network:'internet'}).ok,false);
test("Task 87 policy rejects invalid boundary inputs",()=>{ assert.equal(validateSandbox({network:'internet'}).ok,false); });
