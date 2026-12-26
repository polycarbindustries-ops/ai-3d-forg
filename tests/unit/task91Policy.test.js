import test from "node:test";import assert from "node:assert/strict";
import { orderTasks } from "../../server/agent/task91Policy.js";
// Task 91: integration-dependency-graph; deterministic draft-only policy foundation.
assert.deepEqual(orderTasks([{id:'b',dependsOn:['a']},{id:'a'}]).order,['a','b']);assert.equal(orderTasks([{id:'a',dependsOn:['missing']}]).ok,false);
test("Task 91 policy rejects invalid boundary inputs",()=>{ assert.equal(orderTasks([{id:'a',dependsOn:['missing']}]).ok,false); });
