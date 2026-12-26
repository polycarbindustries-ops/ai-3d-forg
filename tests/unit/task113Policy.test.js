import test from "node:test";
import assert from "node:assert/strict";
// Task 113: release-audit-dashboard. Deterministic, draft-only policy test.
export function buildAuditSummary(events=[]){const allowed=new Set(['test-pass','test-fail','review-approved','review-rejected','policy-block']);const safe=events.filter(e=>allowed.has(e.type));return {total:safe.length,passed:safe.filter(e=>e.type==='test-pass').length,failed:safe.filter(e=>e.type==='test-fail').length,productionReady:false,ownerApprovalRequired:true}}
test("Task 113 policy contract",()=>{assert.equal(buildAuditSummary([{type:'test-pass'},{type:'deploy'}]).total,1);assert.equal(buildAuditSummary([]).productionReady,false);});
