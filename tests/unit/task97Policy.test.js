import test from "node:test";
import assert from "node:assert/strict";
// Task 97: zero-cost-budget-guard. Deterministic, draft-only policy test.
export function authorizeFreeCall({estimatedCostUsd=0,verifiedFreeQuota=false,ownerApproved=false}={}){return {allowed:estimatedCostUsd===0&&verifiedFreeQuota===true&&ownerApproved===true,spendCapUsd:0}}
test("Task 97 policy contract",()=>{assert.equal(authorizeFreeCall({verifiedFreeQuota:true,ownerApproved:true}).allowed,true);assert.equal(authorizeFreeCall({estimatedCostUsd:.001,verifiedFreeQuota:true,ownerApproved:true}).allowed,false);});
