import test from "node:test";import assert from "node:assert/strict";
import { createWorkspace } from "../../server/agent/task84Policy.js";
// Task 84: project-workspace-templates; deterministic draft-only policy foundation.
assert.equal(createWorkspace({template:'3d-scene',name:'Demo'}).workspace.status,'draft');assert.equal(createWorkspace({template:'unknown',name:'Demo'}).ok,false);
test("Task 84 rejects unsupported templates and blank names",()=>{ assert.equal(createWorkspace({template:'unknown',name:'Demo'}).ok,false); assert.equal(createWorkspace({template:'3d-scene',name:' '}).ok,false); });
