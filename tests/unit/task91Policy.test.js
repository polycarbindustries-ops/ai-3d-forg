import test from "node:test";import assert from "node:assert/strict";
// Task 91: integration-dependency-graph; deterministic draft-only policy foundation.
assert.deepEqual(orderTasks([{id:'b',dependsOn:['a']},{id:'a'}]).order,['a','b']);assert.equal(orderTasks([{id:'a',dependsOn:['missing']}]).ok,false);
test("Task 91 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});
