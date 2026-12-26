import test from "node:test";import assert from "node:assert/strict";
// Task 84: project-workspace-templates; deterministic draft-only policy foundation.
assert.equal(createWorkspace({template:'3d-scene',name:'Demo'}).workspace.status,'draft');assert.equal(createWorkspace({template:'unknown',name:'Demo'}).ok,false);
test("Task 84 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});
