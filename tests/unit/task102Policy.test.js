import test from "node:test";
import assert from "node:assert/strict";
// Task 102: untrusted-content-quarantine. Deterministic, draft-only policy test.
export function quarantineContent({source='unknown',content='',trusted=false}={}){return {source,content:String(content).slice(0,20000),trusted:trusted===true,executable:false,needsReview:trusted!==true}}
test("Task 102 policy contract",()=>{assert.equal(quarantineContent({content:'hello'}).executable,false);assert.equal(quarantineContent({content:'x'.repeat(30000)}).content.length,20000);});
