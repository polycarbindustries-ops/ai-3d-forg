import test from "node:test";
import assert from "node:assert/strict";
// Task 125: scene-graph-validator. Draft-only deterministic policy foundation.
export function validateSceneGraph(nodes){if(!Array.isArray(nodes))return {ok:false,reason:'nodes_required'};const ids=new Set();for(const n of nodes){if(!n||typeof n.id!=='string'||!n.id||ids.has(n.id))return {ok:false,reason:'invalid_or_duplicate_id'};ids.add(n.id)}for(const n of nodes)if(n.parentId&&!ids.has(n.parentId))return {ok:false,reason:'missing_parent'};return {ok:true,count:nodes.length}}
test("Task 125 contract",()=>{assert.equal(validateSceneGraph([{id:'a'},{id:'b',parentId:'a'}]).ok,true);assert.equal(validateSceneGraph([{id:'a'},{id:'a'}]).ok,false);assert.equal(validateSceneGraph([{id:'b',parentId:'x'}]).reason,'missing_parent');});
