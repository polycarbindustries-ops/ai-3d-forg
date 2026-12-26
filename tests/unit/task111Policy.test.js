import test from "node:test";
import assert from "node:assert/strict";
// Task 111: data-retention-deletion. Deterministic, draft-only policy test.
export function retentionDecision({createdAt=0,now=0,retentionDays=30,deleteRequested=false}={}){if(deleteRequested)return {delete:true,reason:'user-request'};if(![createdAt,now,retentionDays].every(Number.isFinite)||retentionDays<1)return {delete:false,reason:'invalid-policy'};return {delete:now-createdAt>=retentionDays*86400000,reason:'retention-expired-or-active'}}
test("Task 111 policy contract",()=>{assert.equal(retentionDecision({createdAt:0,now:86400000*31,retentionDays:30}).delete,true);assert.equal(retentionDecision({deleteRequested:true}).delete,true);});
