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

test("restores valid persisted snapshots and ignores unconfigured providers",async()=>{
 const store={loadAll:async()=>[
  {providerId:"openai",status:"healthy",checkedAt:1500,latencyMs:25,reason:"ok"},
  {providerId:"other",status:"healthy",checkedAt:1500,latencyMs:1,reason:"ignored"},
  {providerId:"gemini",status:"invalid",checkedAt:1500,latencyMs:1,reason:"bad"}
 ],save:async()=>{}};
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"},{id:"gemini"}],store,clock:()=>1600});
 await monitor.initialize();
 assert.deepEqual(monitor.getStatus().map(x=>x.status),["healthy","stale"]);
});
test("persists manual probe results and fails closed when persistence fails",async()=>{
 const saved=[];
 const store={loadAll:async()=>[],save:async record=>{saved.push(record);}};
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"}],probes:{openai:async()=>true},store,clock:()=>2000});
 await monitor.initialize();
 const [result]=await monitor.runChecks();
 assert.equal(result.status,"healthy");assert.equal(saved.length,1);assert.equal(saved[0].providerId,"openai");
 const failing=createProviderHealthMonitor({providers:[{id:"gemini"}],probes:{gemini:async()=>true},store:{loadAll:async()=>[],save:async()=>{throw new Error("db down");}},clock:()=>3000});
 const [failed]=await failing.runChecks();assert.equal(failed.status,"unavailable");assert.equal(failed.reason,"health_persistence_failed");
});
test("rejects invalid persisted snapshot collections",async()=>{
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"}],store:{loadAll:async()=>({}),save:async()=>{}}});
 await assert.rejects(monitor.initialize(),/snapshot is invalid/);
});

test("does not probe disabled providers during default or explicit checks",async()=>{
 let calls=0;
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai",enabled:false},{id:"gemini",enabled:true}],
  probes:{openai:async()=>{calls++;return true;},gemini:async()=>{calls++;return true;}}
 });
 const defaults=await monitor.runChecks();
 assert.deepEqual(defaults.map(x=>x.providerId),["gemini"]);
 assert.equal(calls,1);
 const [disabled]=await monitor.runChecks({providerIds:["openai"]});
 assert.equal(disabled.status,"unknown");
 assert.equal(disabled.reason,"provider_disabled");
 assert.equal(calls,1);
 assert.equal(monitor.getStatus()[0].enabled,false);
});
test("restored healthy state cannot cause a disabled provider probe",async()=>{
 let calls=0;
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai",enabled:false}],
  probes:{openai:async()=>{calls++;return true;}},
  store:{loadAll:async()=>[{providerId:"openai",status:"healthy",checkedAt:Date.now(),latencyMs:5,reason:"ok"}],save:async()=>{}}
 });
 await monitor.initialize();
 const [record]=await monitor.runChecks({providerIds:["openai"]});
 assert.equal(calls,0);
 assert.equal(record.reason,"provider_disabled");
});

test("marks future persisted health timestamps stale under clock skew",async()=>{
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai"}],
  store:{loadAll:async()=>[{providerId:"openai",status:"healthy",checkedAt:5000,latencyMs:10,reason:"ok"}],save:async()=>{}},
  clock:()=>4000
 });
 await monitor.initialize();
 const [status]=monitor.getStatus();
 assert.equal(status.status,"stale");
 assert.equal(status.reason,"health_data_clock_skew");
});
test("fails closed when the system clock moves behind a previously healthy probe",async()=>{
 let now=5000;
 const monitor=createProviderHealthMonitor({providers:[{id:"openai"}],probes:{openai:async()=>true},clock:()=>now});
 await monitor.runChecks();
 assert.equal(monitor.getStatus()[0].status,"healthy");
 now=4000;
 const [status]=monitor.getStatus();
 assert.equal(status.status,"stale");
 assert.equal(status.reason,"health_data_clock_skew");
});

test("future-dated healthy snapshots do not become healthy when the clock catches up",async()=>{
 let now=4000;
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai"}],
  store:{loadAll:async()=>[{providerId:"openai",status:"healthy",checkedAt:5000,latencyMs:10,reason:"ok"}],save:async()=>{}},
  clock:()=>now
 });
 await monitor.initialize();
 assert.equal(monitor.getStatus()[0].status,"stale");
 now=5000;
 const [status]=monitor.getStatus();
 assert.equal(status.status,"stale");
 assert.equal(status.reason,"health_data_clock_skew");
});

test("a late older probe cannot overwrite a newer in-memory health result",async()=>{
 let calls=0,releaseFirst;
 const firstGate=new Promise(resolve=>{releaseFirst=resolve;});
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai"}],
  probes:{openai:async()=>{
   calls++;
   if(calls===1)return await firstGate;
   return true;
  }},
  clock:()=>5000
 });
 const firstRun=monitor.runChecks();
 await new Promise(resolve=>setImmediate(resolve));
 const secondRun=monitor.runChecks();
 const [second]=await secondRun;
 assert.equal(second.status,"healthy");
 releaseFirst({healthy:false,reason:"late_old_result"});
 const [first]=await firstRun;
 assert.equal(first.status,"healthy");
 assert.equal(monitor.getStatus()[0].status,"healthy");
 assert.equal(monitor.getStatus()[0].reason,"ok");
});

test("reconciles in-memory health with a newer authoritative persisted record",async()=>{
 const authoritative={providerId:"openai",status:"healthy",checkedAt:9000,latencyMs:8,reason:"newer_other_instance"};
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai"}],
  probes:{openai:async()=>({healthy:false,reason:"older_local_result"})},
  store:{loadAll:async()=>[],save:async()=>({...authoritative})},
  clock:()=>8000
 });
 await monitor.initialize();
 const [result]=await monitor.runChecks();
 assert.deepEqual(result,authoritative);
 const [status]=monitor.getStatus();
 assert.equal(status.status,"stale");
 assert.equal(status.reason,"health_data_clock_skew");
 assert.equal(status.checkedAt,0);
});

test("initialization is single-flight, idempotent, and precedes checks",async()=>{
 let loads=0,releaseLoad;
 const loadGate=new Promise(resolve=>{releaseLoad=resolve;});
 const store={loadAll:async()=>{loads++;return await loadGate;},save:async record=>({...record})};
 let now=2000;
 const monitor=createProviderHealthMonitor({
  providers:[{id:"openai"}],
  probes:{openai:async()=>true},
  store,
  clock:()=>now
 });
 const firstInit=monitor.initialize();
 const secondInit=monitor.initialize();
 const checks=monitor.runChecks();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(loads,1);
 releaseLoad([{providerId:"openai",status:"degraded",checkedAt:1000,latencyMs:20,reason:"restored"}]);
 await Promise.all([firstInit,secondInit]);
 const [result]=await checks;
 assert.equal(result.status,"healthy");
 assert.equal(result.checkedAt,2000);
 now=2100;
 await monitor.initialize();
 assert.equal(loads,1);
 const [status]=monitor.getStatus();
 assert.equal(status.status,"healthy");
 assert.equal(status.checkedAt,2000);
 assert.equal(status.reason,"ok");
});
