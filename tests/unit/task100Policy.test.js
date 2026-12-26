import test from "node:test";
import assert from "node:assert/strict";
// Task 100: multi-model-consensus. Deterministic, draft-only policy test.
export function compareResponses(responses=[]){const valid=responses.filter(r=>typeof r.answer==='string'&&r.answer.trim());const counts=new Map();for(const r of valid){const k=r.answer.trim().toLowerCase();counts.set(k,(counts.get(k)||0)+1)}const top=[...counts].sort((a,b)=>b[1]-a[1])[0];return {count:valid.length,consensus:top?top[0]:null,agreement:top&&valid.length?top[1]/valid.length:0,requiresHumanReview:true}}
test("Task 100 policy contract",()=>{assert.equal(compareResponses([{answer:'Yes'},{answer:'yes'},{answer:'No'}]).agreement,2/3);assert.equal(compareResponses([]).consensus,null);});
