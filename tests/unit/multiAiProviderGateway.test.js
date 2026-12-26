import test from "node:test";
import assert from "node:assert/strict";
import { createMultiAiGateway } from "../../server/agent/multiAiProviderGateway.js";
const key = "test-key-not-real-123";
const config = { enabled: true, ownerApproved: true, freeQuotaVerified: true, maxSpendUsd: 0 };
test("providers are disabled unless explicitly enabled", async () => {
 const g=createMultiAiGateway({env:{GEMINI_API_KEY:key}});
 assert.equal((await g.generate({provider:"gemini",model:"gemini-test",prompt:"hello"})).reason,"provider-disabled");
});
test("blocks missing owner approval and unverified billing quota", async () => {
 const g=createMultiAiGateway({providers:{gemini:config},env:{GEMINI_API_KEY:key},fetchImpl:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:"ok"}]}}]})})});
 assert.equal((await g.generate({provider:"gemini",model:"gemini-test",prompt:"hello",freeQuotaVerified:true})).reason,"owner-approval-required");
 assert.equal((await g.generate({provider:"gemini",model:"gemini-test",prompt:"hello",ownerApproved:true})).reason,"zero-spend-verified-quota-required");
});
test("calls Gemini official endpoint with header key, never URL key", async () => {
 let seen;
 const g=createMultiAiGateway({providers:{gemini:config},env:{GEMINI_API_KEY:key},fetchImpl:async(url,opts)=>{seen={url,opts};return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"research result"}]}}]})}}});
 const r=await g.generate({provider:"gemini",model:"gemini-test",prompt:"Summarize public docs",ownerApproved:true,freeQuotaVerified:true,maxSpendUsd:0});
 assert.equal(r.ok,true);assert.equal(seen.url,"https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent");assert.equal(seen.opts.headers["x-goog-api-key"],key);assert.equal(seen.url.includes(key),false);
});
test("calls Claude Messages API using official endpoint", async () => {
 let seen;
 const g=createMultiAiGateway({providers:{claude:config},env:{ANTHROPIC_API_KEY:key},fetchImpl:async(url,opts)=>{seen={url,opts};return {ok:true,json:async()=>({content:[{type:"text",text:"review result"}],usage:{input_tokens:2}})}}});
 const r=await g.generate({provider:"claude",model:"claude-test",prompt:"Review this public code",ownerApproved:true,freeQuotaVerified:true,maxSpendUsd:0});
 assert.equal(r.ok,true);assert.equal(seen.url,"https://api.anthropic.com/v1/messages");assert.equal(seen.opts.headers["x-api-key"],key);
});
test("rejects private data, bad prompts and excess calls", async () => {
 let calls=0;
 const g=createMultiAiGateway({providers:{gemini:{...config,maxCallsPerRun:1}},env:{GEMINI_API_KEY:key},fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"ok"}]}}]})}}});
 const base={provider:"gemini",model:"gemini-test",prompt:"hello",ownerApproved:true,freeQuotaVerified:true,maxSpendUsd:0};
 assert.equal((await g.generate({...base,dataClass:"private"})).reason,"data-class-not-allowed");
 assert.equal((await g.generate(base)).ok,true);
 assert.equal((await g.generate(base)).reason,"provider-call-limit-reached");
 assert.equal(calls,1);
});
test("does not expose credentials in errors", async () => {
 const g=createMultiAiGateway({providers:{claude:config},env:{ANTHROPIC_API_KEY:key},fetchImpl:async()=>{throw new Error("request failed with "+key)}});
 const r=await g.generate({provider:"claude",model:"claude-test",prompt:"hello",ownerApproved:true,freeQuotaVerified:true,maxSpendUsd:0});
 assert.equal(r.reason,"provider-transport-failed");assert.equal(JSON.stringify(r).includes(key),false);
});
