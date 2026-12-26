import test from "node:test";
import assert from "node:assert/strict";
// Task 99: model-capability-matcher. Deterministic, draft-only policy test.
export function matchModel({required=[],models=[]}={}){return models.filter(m=>m.free===true&&required.every(c=>(m.capabilities||[]).includes(c))).map(m=>m.id)}
test("Task 99 policy contract",()=>{assert.deepEqual(matchModel({required:['text','json'],models:[{id:'a',free:true,capabilities:['text','json']},{id:'b',free:false,capabilities:['text','json']}]}),['a']);});
