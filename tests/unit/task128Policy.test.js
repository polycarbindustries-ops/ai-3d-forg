import test from "node:test";
import assert from "node:assert/strict";
// Task 128: three-d-autosave-revision-policy. Draft-only deterministic policy foundation.
export function nextRevision(current=0){if(!Number.isSafeInteger(current)||current<0)throw new TypeError('invalid revision');return current+1}
test("Task 128 contract",()=>{assert.equal(nextRevision(0),1);assert.equal(nextRevision(4),5);assert.throws(()=>nextRevision(-1));});
