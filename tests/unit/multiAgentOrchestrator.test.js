import test from "node:test";
import assert from "node:assert/strict";
import { createMultiAgentOrchestrator } from "../../server/agent/multiAgentOrchestrator.js";

test("runs dependency graph in order and passes dependency outputs", async () => {
  const calls = [];
  const engine = createMultiAgentOrchestrator({ executeAgent: async ({role,inputs}) => {
    calls.push(role);
    return role === "research" ? {facts: 3} : {checked: inputs.research.facts};
  }});
  const result = await engine.run({tasks:[
    {id:"r",role:"research",task:"Collect facts"},
    {id:"q",role:"qa",task:"Check facts",dependsOn:["r"]}
  ]});
  assert.equal(result.success,true);
  assert.deepEqual(calls,["research","qa"]);
  assert.deepEqual(result.tasks[1].output,{checked:3});
});

test("rejects unknown roles, missing dependencies, cycles and oversized plans", async () => {
  const engine = createMultiAgentOrchestrator({executeAgent:async()=>null});
  await assert.rejects(engine.run({tasks:[{id:"a",role:"unknown",task:"x"}]}),/Unsupported agent role/);
  await assert.rejects(engine.run({tasks:[{id:"a",role:"qa",task:"x",dependsOn:["missing"]}]}),/Unknown dependency/);
  await assert.rejects(engine.run({tasks:[
    {id:"a",role:"qa",task:"x",dependsOn:["b"]},
    {id:"b",role:"qa",task:"y",dependsOn:["a"]}
  ]}),/cycle/);
  await assert.rejects(engine.run({tasks:Array.from({length:33},(_,i)=>({id:"t"+i,role:"qa",task:"x"}))}),/outside configured bounds/);
});

test("approval-required tasks are blocked unless approval adapter explicitly returns true", async () => {
  let executed = false;
  const engine = createMultiAgentOrchestrator({executeAgent:async()=>{executed=true;},requestApproval:async()=>false});
  const result = await engine.run({tasks:[{id:"publish",role:"business",task:"Publish campaign",requiresApproval:true}]});
  assert.equal(result.status,"incomplete");
  assert.equal(result.tasks[0].state,"blocked");
  assert.equal(executed,false);
});

test("failed task stops downstream tasks", async () => {
  let downstream = false;
  const engine = createMultiAgentOrchestrator({executeAgent:async({role})=>{
    if(role==="research") throw new Error("research unavailable");
    downstream=true;
  }});
  const result = await engine.run({tasks:[
    {id:"r",role:"research",task:"Research"},
    {id:"c",role:"coding",task:"Build",dependsOn:["r"]}
  ]});
  assert.equal(result.status,"stopped");
  assert.equal(result.tasks[0].state,"failed");
  assert.equal(result.tasks[1].state,"blocked");
  assert.equal(downstream,false);
});

test("parent AbortSignal cancels execution", async () => {
  const parent = new AbortController();
  const engine = createMultiAgentOrchestrator({executeAgent:async({signal})=>{
    await new Promise(resolve=>signal.addEventListener("abort",resolve,{once:true}));
    return "late";
  }});
  const pending = engine.run({tasks:[{id:"a",role:"3d",task:"Generate"}]},{signal:parent.signal});
  parent.abort(new Error("owner stop"));
  const result = await pending;
  assert.equal(result.status,"stopped");
  assert.equal(result.tasks[0].state,"cancelled");
});

test("bounds concurrency and task timeout", async () => {
  let active=0,max=0;
  const engine=createMultiAgentOrchestrator({maxConcurrency:2,executeAgent:async()=>{
    active++;max=Math.max(max,active);
    await new Promise(resolve=>setTimeout(resolve,5));
    active--;return true;
  }});
  const result=await engine.run({tasks:Array.from({length:4},(_,i)=>({id:"t"+i,role:"qa",task:"check"}))});
  assert.equal(result.success,true);assert.equal(max,2);
  const timeoutEngine=createMultiAgentOrchestrator({timeoutMs:100,executeAgent:async()=>new Promise(()=>{})});
  const timed=await timeoutEngine.run({tasks:[{id:"slow",role:"research",task:"Slow",timeoutMs:100}]});
  assert.equal(timed.tasks[0].state,"failed");
  assert.match(timed.tasks[0].error,/timed out/);
});
