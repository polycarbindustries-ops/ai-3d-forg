import test from "node:test";
import assert from "node:assert/strict";
// Task 94: free-provider-registry. Deterministic, draft-only policy test.
export function listEligibleProviders(providers=[]){return providers.filter(p=>p.official===true&&p.free===true&&p.termsReviewed===true&&p.ageEligible===true).map(p=>p.id)}
test("Task 94 policy contract",()=>{assert.deepEqual(listEligibleProviders([{id:'a',official:true,free:true,termsReviewed:true,ageEligible:true},{id:'b',official:true,free:false,termsReviewed:true,ageEligible:true}]),['a']);});
