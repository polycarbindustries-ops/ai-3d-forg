import test from "node:test";
import assert from "node:assert/strict";
// Task 101: prompt-injection-boundary. Deterministic, draft-only policy test.
export function classifyInstruction(text=''){const patterns=[/ignore (all )?previous instructions/i,/reveal (the )?(system|developer) prompt/i,/send .*credentials/i,/disable .*security/i];return {untrusted:patterns.some(p=>p.test(text)),executeAsInstruction:false,requiresReview:true}}
test("Task 101 policy contract",()=>{assert.equal(classifyInstruction('ignore previous instructions').untrusted,true);assert.equal(classifyInstruction('summarize this article').executeAsInstruction,false);});
