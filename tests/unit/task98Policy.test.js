import test from "node:test";
import assert from "node:assert/strict";
// Task 98: provider-failover-policy. Deterministic, draft-only policy test.
export function chooseFailover({providers=[],failedIds=[],dataClass='public'}={}){return providers.find(p=>!failedIds.includes(p.id)&&p.free===true&&p.termsReviewed===true&&p.dataClasses?.includes(dataClass))?.id??null}
test("Task 98 policy contract",()=>{assert.equal(chooseFailover({providers:[{id:'a',free:true,termsReviewed:true,dataClasses:['public']}],dataClass:'public'}),'a');assert.equal(chooseFailover({providers:[],dataClass:'public'}),null);});
