import test from "node:test";import assert from "node:assert/strict";
import { checkAccessibility } from "../../server/agent/task81Policy.js";
// Task 81: accessibility-localization; deterministic draft-only policy foundation.
assert.equal(checkAccessibility({captions:true,keyboard:true,contrastReviewed:true}).ok,true);assert.equal(checkAccessibility({}).ok,false);
test("Task 81 requires every accessibility gate",()=>{ assert.equal(checkAccessibility({captions:true,keyboard:true,contrastReviewed:false}).ok,false); });
