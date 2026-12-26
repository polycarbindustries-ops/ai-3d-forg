import test from "node:test";
import assert from "node:assert/strict";
import { createMultiProviderRouter, createProviderConfigsFromEnv } from "../../server/agent/multiProviderRouter.js";

const openai = {id:"openai",protocol:"openai-chat-completions",endpoint:"https://api.example.test/v1",model:"test-chat",apiKey:"test-key",priority:1,capabilities:["chat","coding"]};
const gemini = {id:"gemini",protocol:"gemini-generate-content",endpoint:"https://generativelanguage.example.test/v1beta",model:"test-flash",apiKey:"test-key-2",priority:2,capabilities:["chat","vision"]};
const messages=[{role:"user",content:"Hello"}];
let reservationSequence=0;
const testUsageGuard={
 reserve:async()=>({allowed:true,reservationId:"test-reservation-"+(++reservationSequence)}),
 settle:async()=>true,
 release:async()=>true
};

test("routes to preferred capable provider and never exposes credentials in provider listing", async()=>{
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai,gemini],fetchImpl:async(url,opts)=>{
  assert.equal(opts.headers.Authorization,"Bearer test-key");
  return {ok:true,json:async()=>({model:"test-chat",choices:[{message:{content:"Hello back"}}]})};
 }});
 const result=await router.complete({messages,preferredProvider:"openai"});
 assert.equal(result.provider,"openai");assert.equal(result.text,"Hello back");
 assert.equal(JSON.stringify(router.listProviders()).includes("test-key"),false);
});

test("falls back to next provider after retryable failure",async()=>{
 let calls=0;
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,fallbackAllowlist:[{from:"openai",to:"gemini",capability:"chat"}],providers:[openai,gemini],fetchImpl:async(url)=>{
  calls++;
  if(String(url).includes("api.example.test")) return {ok:false,status:503};
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"Gemini response"}]}}]})};
 }});
 const result=await router.complete({messages});
 assert.equal(result.provider,"gemini");assert.equal(result.fallbackUsed,true);assert.equal(calls,2);
});

test("does not fallback on authentication/configuration errors",async()=>{
 let calls=0;
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai,gemini],fetchImpl:async()=>{calls++;return {ok:false,status:401};}});
 await assert.rejects(router.complete({messages}),/All eligible/);
 assert.equal(calls,1);
});

test("filters by capability and rejects when no provider supports it",async()=>{
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],fetchImpl:async()=>{throw new Error("should not call");}});
 await assert.rejects(router.complete({messages,capability:"vision"}),/No healthy configured provider/);
});

test("opens circuit after repeated transient failures and skips provider during cooldown",async()=>{
 let now=1000,calls=0;
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,fallbackAllowlist:[{from:"openai",to:"gemini",capability:"chat"}],providers:[openai,gemini],clock:()=>now,failureThreshold:1,cooldownMs:1000,fetchImpl:async(url)=>{
  calls++;
  if(String(url).includes("api.example.test")) return {ok:false,status:503};
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"ok"}]}}]})};
 }});
 await router.complete({messages});
 assert.equal(router.listProviders()[0].circuitOpen,true);
 await router.complete({messages});
 assert.equal(calls,3);
 now+=1001;
 assert.equal(router.listProviders()[0].circuitOpen,false);
});

test("supports abort signal and validates bounded request inputs",async()=>{
 const controller=new AbortController();controller.abort(new Error("cancelled"));
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],fetchImpl:async()=>({ok:true,json:async()=>({choices:[{message:{content:"ok"}}]})})});
 await assert.rejects(router.complete({messages,signal:controller.signal}),/cancelled/);
 await assert.rejects(router.complete({messages:[]}),/1 to 40/);
 await assert.rejects(router.complete({messages, maxOutputTokens:5000}),/1 and 4096/);
});

test("Gemini adapter sends system instruction and normalizes response",async()=>{
 let sent;
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[gemini],fetchImpl:async(url,opts)=>{
  sent={url:String(url),body:JSON.parse(opts.body)};
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"Gemini says hi"}]}}],usageMetadata:{totalTokenCount:7}})};
 }});
 const result=await router.complete({messages:[{role:"system",content:"Be concise"},{role:"user",content:"Hi"}]});
 assert.equal(result.text,"Gemini says hi");assert.equal(result.usage.totalTokenCount,7);
 assert.equal(sent.body.systemInstruction.parts[0].text,"Be concise");
 assert.equal(new URL(sent.url).searchParams.get("key"),"test-key-2");
});

test("environment config only returns providers with supplied keys",()=>{
 const result=createProviderConfigsFromEnv({OPENAI_API_KEY:"abc",OPENAI_MODEL:"model-x"});
 assert.equal(result.length,1);assert.equal(result[0].model,"model-x");
 assert.equal(createProviderConfigsFromEnv({}).length,0);
});

test("rejects insecure endpoints and malformed provider config",()=>{
 assert.throws(()=>createMultiProviderRouter({usageGuard:testUsageGuard,providers:[{...openai,endpoint:"http://example.com"}]}),/HTTPS/);
 assert.throws(()=>createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai,{...openai}]}),/unique/);
});

test("falls back after a provider timeout",async()=>{
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,fallbackAllowlist:[{from:"openai",to:"gemini",capability:"chat"}],providers:[openai,gemini],timeoutMs:100,fetchImpl:async(url,opts)=>{
  if(String(url).includes("api.example.test")) return new Promise((resolve,reject)=>{
   opts.signal.addEventListener("abort",()=>reject(opts.signal.reason),{once:true});
  });
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"fallback after timeout"}]}}]})};
 }});
 const result=await router.complete({messages});
 assert.equal(result.provider,"gemini");
 assert.equal(result.fallbackUsed,true);
});

test("rejects combined prompt length above configured hard limit",async()=>{
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],fetchImpl:async()=>{throw new Error("should not call");}});
 await assert.rejects(router.complete({messages:[
  {role:"user",content:"a".repeat(12000)},
  {role:"user",content:"b".repeat(9000)}
 ]}),/Combined prompt exceeds/);
});

test("blocks paid provider calls without an approved usage guard",async()=>{
 let calls=0;
 const router=createMultiProviderRouter({providers:[openai],fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({choices:[{message:{content:"should not run"}}]})};}});
 await assert.rejects(router.complete({messages}),/budget guard is required/);
 assert.equal(calls,0);
});

test("blocks provider calls when owner budget denies reservation",async()=>{
 let calls=0;
 const router=createMultiProviderRouter({usageGuard:{reserve:async()=>({allowed:false,reason:"daily_cost_budget_exceeded"}),settle:async()=>true,release:async()=>true},providers:[openai],fetchImpl:async()=>{calls++;}});
 await assert.rejects(router.complete({messages}),/No eligible provider has an enabled budget/);
 assert.equal(calls,0);
});

test("reports provider suspension when actual usage exceeds the hard cap",async()=>{
 const guard={reserve:async()=>({allowed:true,reservationId:"overage-test"}),settle:async()=>({settled:true,overBudget:true,suspended:true}),release:async()=>true};
 const router=createMultiProviderRouter({usageGuard:guard,providers:[openai],fetchImpl:async()=>({ok:true,json:async()=>({choices:[{message:{content:"done"}}]})})});
 const result=await router.complete({messages});
 assert.equal(result.success,true);
 assert.equal(result.providerSuspended,true);
});

test("passes a stable provider-scoped idempotency key to usage reservation",async()=>{
 let seen;
 const guard={reserve:async(args)=>(seen=args,{allowed:true,reservationId:"idem-test"}),settle:async()=>true,release:async()=>true};
 const router=createMultiProviderRouter({usageGuard:guard,providers:[openai],fetchImpl:async()=>({ok:true,json:async()=>({choices:[{message:{content:"ok"}}]})})});
 await router.complete({messages,requestId:"job-123"});
 assert.equal(seen.requestId,"job-123.openai");
 await assert.rejects(router.complete({messages,requestId:"bad key"}),/safe idempotency key/);
});

test("duplicate request rejection prevents provider fallback",async()=>{
 let calls=0;
 const guard={reserve:async()=>({allowed:false,reason:"duplicate_request_id"}),settle:async()=>true,release:async()=>true};
 const router=createMultiProviderRouter({usageGuard:guard,providers:[openai,gemini],fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({choices:[{message:{content:"should not run"}}]})};}});
 await assert.rejects(router.complete({messages,requestId:"same-request"}),/fallback is blocked/);
 assert.equal(calls,0);
});

test("does not fail over without an explicit transition allowlist",async()=>{
 let calls=0;
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai,gemini],fetchImpl:async(url)=>{
  calls++;if(String(url).includes("api.example.test"))return {ok:false,status:503};
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"must not be called"}]}}]})};
 }});
 await assert.rejects(router.complete({messages}),/All eligible/);
 assert.equal(calls,1);
});
test("rejects fallback rules referencing unknown providers",()=>{
 assert.throws(()=>createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],fallbackAllowlist:[{from:"openai",to:"unknown",capability:"chat"}]}),/configured providers/);
});

test("router consults persistent circuit state before provider inference",async()=>{
 let calls=0;
 const store={getState:async(id)=>({providerId:id,failures:3,openUntil:Date.now()+60000}),recordFailure:async()=>{},recordSuccess:async()=>{}};
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,circuitBreakerStore:store,providers:[openai],fetchImpl:async()=>{calls++;throw new Error("must not call");}});
 await assert.rejects(router.complete({messages}),/No eligible provider/);
 assert.equal(calls,0);
});
test("router persists provider failures and resets the persistent breaker after success",async()=>{
 const events=[];
 const store={getState:async(id)=>({providerId:id,failures:0,openUntil:0}),recordFailure:async(id,policy)=>events.push(["failure",id,policy.failureThreshold]),recordSuccess:async(id)=>events.push(["success",id])};
 const failRouter=createMultiProviderRouter({usageGuard:testUsageGuard,circuitBreakerStore:store,providers:[openai],fetchImpl:async()=>({ok:false,status:503})});
 await assert.rejects(failRouter.complete({messages}));
 const okRouter=createMultiProviderRouter({usageGuard:testUsageGuard,circuitBreakerStore:store,providers:[openai],fetchImpl:async()=>({ok:true,json:async()=>({choices:[{message:{content:"ok"}}]})})});
 await okRouter.complete({messages});
 assert.deepEqual(events,[["failure","openai",2],["success","openai"]]);
});


test("strict provider health policy only routes to fresh healthy providers",async()=>{
 let calls=0;
 const monitor={getStatus:()=>[
  {providerId:"openai",status:"stale"},
  {providerId:"gemini",status:"healthy"}
 ]};
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai,gemini],providerHealthMonitor:monitor,providerHealthPolicy:"require-healthy",fetchImpl:async(url)=>{calls++;assert.match(String(url),/generativelanguage/);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"healthy route"}]}}]})};}});
 const result=await router.complete({messages});
 assert.equal(result.provider,"gemini");assert.equal(calls,1);
});

test("strict health policy fails closed for unknown, degraded, unavailable and stale providers",async()=>{
 let calls=0;
 for (const status of ["unknown","degraded","unavailable","stale"]) {
  const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],providerHealthMonitor:{getStatus:()=>[{providerId:"openai",status}]},providerHealthPolicy:"require-healthy",fetchImpl:async()=>{calls++;throw new Error("must not call");}});
  await assert.rejects(router.complete({messages}),/No provider passed/);
 }
 assert.equal(calls,0);
});

test("strict health policy fails closed when monitor read fails and requires monitor at construction",async()=>{
 assert.throws(()=>createMultiProviderRouter({providers:[openai],providerHealthPolicy:"require-healthy"}),/needs a provider health monitor/);
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],providerHealthMonitor:{getStatus:()=>{throw new Error("store down");}},providerHealthPolicy:"require-healthy",fetchImpl:async()=>{throw new Error("must not call");}});
 await assert.rejects(router.complete({messages}),/health unavailable/);
});

test("health gating never bypasses usage budget or explicit fallback allowlist",async()=>{
 let calls=0;
 const monitor={getStatus:()=>[{providerId:"openai",status:"healthy"},{providerId:"gemini",status:"healthy"}]};
 const deniedGuard={reserve:async()=>({allowed:false,reason:"budget-disabled"}),settle:async()=>true,release:async()=>true};
 const budgetRouter=createMultiProviderRouter({usageGuard:deniedGuard,providers:[openai],providerHealthMonitor:monitor,providerHealthPolicy:"require-healthy",fetchImpl:async()=>{calls++;}});
 await assert.rejects(budgetRouter.complete({messages}),/No eligible provider has an enabled budget/);
 const fallbackRouter=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai,gemini],providerHealthMonitor:monitor,providerHealthPolicy:"require-healthy",fetchImpl:async(url)=>{calls++;return {ok:false,status:503};}});
 await assert.rejects(fallbackRouter.complete({messages}),/All eligible/);
 assert.equal(calls,1);
});

test("disabled health policy preserves legacy routing when no monitor is configured",async()=>{
 const router=createMultiProviderRouter({usageGuard:testUsageGuard,providers:[openai],fetchImpl:async()=>({ok:true,json:async()=>({choices:[{message:{content:"legacy route"}}]})})});
 const result=await router.complete({messages});
 assert.equal(result.provider,"openai");
 assert.equal(router.listProviders()[0].healthStatus,"not-enforced");
});
