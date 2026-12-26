import test from "node:test";
import assert from "node:assert/strict";
// Task 118: project-context-isolation. Draft-only deterministic policy foundation.
export function canAttachContext(activeProjectId,resourceProjectId){return typeof activeProjectId==='string'&&activeProjectId.length>0&&activeProjectId===resourceProjectId}
test("Task 118 contract",()=>{assert.equal(canAttachContext('a','a'),true);assert.equal(canAttachContext('a','b'),false);assert.equal(canAttachContext('',''),false);});
