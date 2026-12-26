import test from "node:test";
import assert from "node:assert/strict";
// Task 129: undo-redo-history-reducer. Draft-only deterministic policy foundation.
export function pushHistory(history,value,max=50){const past=Array.isArray(history?.past)?history.past:[];return {past:[...past,value].slice(-max),future:[]}}
test("Task 129 contract",()=>{assert.deepEqual(pushHistory({past:[1],future:[2]},3),{past:[1,3],future:[]});assert.equal(pushHistory({past:[]},1).past.length,1);});
