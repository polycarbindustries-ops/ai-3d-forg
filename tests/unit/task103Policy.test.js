import test from "node:test";
import assert from "node:assert/strict";
// Task 103: citation-evidence-check. Deterministic, draft-only policy test.
export function checkEvidence({claims=[],citations=[]}={}){const ids=new Set(citations.filter(c=>c.verified===true&&typeof c.url==='string'&&c.url.startsWith('https://')).map(c=>c.id));const unsupported=claims.filter(c=>!c.citationIds?.some(id=>ids.has(id))).map(c=>c.id);return {supported:unsupported.length===0,unsupported}}
test("Task 103 policy contract",()=>{assert.equal(checkEvidence({claims:[{id:'c',citationIds:['s']}],citations:[{id:'s',url:'https://x',verified:true}]}).supported,true);assert.equal(checkEvidence({claims:[{id:'c'}]}).supported,false);});
