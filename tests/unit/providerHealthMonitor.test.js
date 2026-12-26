import test from "node:test";
import assert from "node:assert/strict";
import {createProviderHealthMonitor} from "../../server/agent/providerHealthMonitor.js";
test("reports provider health without exposing probe payloads",async()=>{
 let now=1000;const monitor=createProviderHealthMonitor({providers:[{id:"openai"}],probes:{openai:async()=>({healthy:true,secret:"never-return"})},clock:()=>now});
 const [result]=await monitor.runChecks();assert.equal(result.status,"healthy");assert.equal("secret" in result,false);
 assert.equal(monitor.getStatus()[0].status,"healthy");
});
test("classifies degraded, unavailable and missing adapters distinctly",async()=>{
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"},{id:"gemini"},{id:"local"}],probes:{openai:async()=>({healthy:false,reason:"rate-limited"}),gemini:async()=>{throw new Error("network-down");}}});
 const results=await monitor.runChecks();
 assert.deepEqual(results.map(x=>x.status),["degraded","unavailable","unknown"]);
});
test("marks old health snapshots stale",async()=>{
 let now=1000;const monitor=createProviderHealthMonitor({providers:[{id:"openai"}],probes:{openai:async()=>true},clock:()=>now,staleAfterMs:1000});
 await monitor.runChecks();now=2001;assert.equal(monitor.getStatus()[0].status,"stale");
});
test("bounds probe timeouts and concurrency and handles timeout",async()=>{
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"}],probes:{openai:()=>new Promise(()=>{})},timeoutMs:100});
 const [result]=await monitor.runChecks();assert.equal(result.status,"unavailable");assert.match(result.reason,/timed out/);
});
test("validates provider IDs, duplicates and requested subsets",async()=>{
 assert.throws(()=>createProviderHealthMonitor({providers:[{id:"../openai"}]}),/safe identifier/);
 assert.throws(()=>createProviderHealthMonitor({providers:[{id:"openai"},{id:"openai"}]}),/unique/);
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"}]});
 await assert.rejects(monitor.runChecks({providerIds:["unknown"]}),/Unknown provider/);
});
test("limits worker concurrency",async()=>{
 let active=0,peak=0;const ids=["p1","p2","p3","p4","p5"];
 const probes=Object.fromEntries(ids.map(id=>[id,async()=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,10));active--;return true;}]));
 const monitor=createProviderHealthMonitor({providers:ids.map(id=>({id})),probes,concurrency:2});
 const results=await monitor.runChecks();assert.equal(results.length,5);assert.equal(peak,2);
});
