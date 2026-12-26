import test from "node:test";
import assert from "node:assert/strict";
// Task 117: conversation-persistence-boundary. Draft-only deterministic policy foundation.
export function persistenceDecision({consent=false,classification='public',provider='local'}={}){if(!consent)return {allow:false,reason:'consent_required'};if(!['public','personal','confidential'].includes(classification))return {allow:false,reason:'unknown_classification'};if(provider!=='local'&&classification!=='public')return {allow:false,reason:'external_private_data_blocked'};return {allow:true}}
test("Task 117 contract",()=>{assert.equal(persistenceDecision().allow,false);assert.equal(persistenceDecision({consent:true,classification:'confidential',provider:'cloud'}).allow,false);assert.equal(persistenceDecision({consent:true}).allow,true);});
