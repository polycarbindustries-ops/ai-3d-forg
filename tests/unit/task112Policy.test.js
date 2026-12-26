import test from "node:test";
import assert from "node:assert/strict";
// Task 112: integration-contract-tests. Deterministic, draft-only policy test.
export function checkContract({required=[],actual={}}={}){const missing=required.filter(k=>!(k in actual));return {valid:missing.length===0,missing,extraKeys:Object.keys(actual).filter(k=>!required.includes(k))}}
test("Task 112 policy contract",()=>{assert.equal(checkContract({required:['id'],actual:{id:'1'}}).valid,true);assert.equal(checkContract({required:['id'],actual:{}}).valid,false);});
