import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresUsageMeter } from "../../server/security/postgresUsageMeter.js";

function fakePool({budget=true,maxRequests=5,maxTokens=10000,maxCost=100000,usage={requests:0,tokens:0,cost:0}}={}){
 const state={budget:budget?{provider_id:"openai",enabled:true,max_requests:maxRequests,max_tokens:maxTokens,max_cost_micro_usd:maxCost,input_rate_micro_usd_per_million:1000000,output_rate_micro_usd_per_million:2000000}:null,usage:[],aggregate:usage};
 const query=async(sql,args=[])=>{
  if(["BEGIN","COMMIT","ROLLBACK"].includes(sql))return {rows:[]};
  if(sql.includes("INSERT INTO titan_provider_budgets")){
   state.budget={provider_id:args[0],enabled:args[1],max_requests:args[2],max_tokens:args[3],max_cost_micro_usd:args[4],input_rate_micro_usd_per_million:args[5],output_rate_micro_usd_per_million:args[6]};return {rows:[state.budget]};
  }
  if(sql.includes("SELECT * FROM titan_provider_budgets"))return {rows:state.budget?[state.budget]:[]};
  if(sql.includes("SELECT reservation_id FROM titan_provider_usage")){const x=state.usage.find(x=>x.provider_id===args[0]&&x.request_id===args[1]);return {rows:x?[{reservation_id:x.reservation_id}]:[]};}
  if(sql.includes("SELECT reservation_id,status FROM titan_provider_usage")){const x=state.usage.find(x=>x.provider_id===args[0]&&x.request_id===args[1]);return {rows:x?[{reservation_id:x.reservation_id,status:x.status}]:[]};}
  if(sql.includes("SELECT provider_id FROM titan_provider_usage")){const x=state.usage.find(x=>x.reservation_id===args[0]);return {rows:x?[{provider_id:x.provider_id}]:[]};}
  if(sql.includes("SELECT * FROM titan_provider_usage"))return {rows:state.usage.filter(x=>x.reservation_id===args[0])};
  if(sql.includes("SUM(input_tokens+output_tokens)")){
   const rows=state.usage.filter(x=>x.provider_id===args[0]&&x.status==="settled");
   return {rows:[{requests:rows.length,tokens:rows.reduce((n,x)=>n+x.input_tokens+x.output_tokens,0),cost:rows.reduce((n,x)=>n+x.actual_cost_micro_usd,0)}]};
  }
  if(sql.includes("COUNT(*)::bigint AS requests")){
   const rows=state.usage.filter(x=>x.provider_id===args[0]&&["reserved","settled"].includes(x.status));
   return {rows:[{requests:Number(state.aggregate.requests)+rows.length,tokens:Number(state.aggregate.tokens)+rows.reduce((n,x)=>n+(x.status==="settled"?x.input_tokens+x.output_tokens:x.reserved_tokens),0),cost:Number(state.aggregate.cost)+rows.reduce((n,x)=>n+(x.status==="settled"?x.actual_cost_micro_usd:x.reserved_cost_micro_usd),0)}]};
  }
  if(sql.includes("INSERT INTO titan_provider_usage")){state.usage.push({reservation_id:args[0],request_id:args[1],provider_id:args[2],status:"reserved",reserved_tokens:args[3],reserved_cost_micro_usd:args[4],input_rate_micro_usd_per_million:args[5],output_rate_micro_usd_per_million:args[6]});return {rows:[]};}
  if(sql.includes("UPDATE titan_provider_usage SET status='settled'")){const x=state.usage.find(x=>x.reservation_id===args[0]);if(x){x.status="settled";x.input_tokens=args[1];x.output_tokens=args[2];x.actual_cost_micro_usd=args[3];}return {rows:[]};}
  if(sql.includes("UPDATE titan_provider_budgets SET enabled=FALSE")){if(state.budget)state.budget.enabled=false;return {rows:[]};}
  if(sql.includes("UPDATE titan_provider_usage SET status='released'")){const x=state.usage.find(x=>x.reservation_id===args[0]);if(x?.status==="reserved"){x.status="released";return {rowCount:1};}return {rowCount:0};}
  if(sql.includes("GROUP BY provider_id"))return {rows:[]};
  return {rows:[],rowCount:0};
 };
 const client={query,release(){}};
 return {state,connect:async()=>client,query};
}

test("duplicate request IDs cannot create a second provider reservation",async()=>{
 const pool=fakePool();const meter=createPostgresUsageMeter({pool});
 const first=await meter.reserve({providerId:"openai",requestId:"stable-job-01",promptChars:50,maxOutputTokens:50});
 const second=await meter.reserve({providerId:"openai",requestId:"stable-job-01",promptChars:50,maxOutputTokens:50});
 assert.equal(first.allowed,true);assert.equal(second.allowed,false);assert.equal(second.reason,"duplicate_request_id");
 assert.equal(pool.state.usage.length,1);
});
test("blocks providers without an enabled owner budget",async()=>{
 const meter=createPostgresUsageMeter({pool:fakePool({budget:false})});
 assert.deepEqual(await meter.reserve({providerId:"openai",promptChars:100,maxOutputTokens:100}),{allowed:false,reason:"provider_budget_disabled"});
});
test("reserves budget before inference and settles measured usage",async()=>{
 const pool=fakePool();const meter=createPostgresUsageMeter({pool,clock:()=>Date.UTC(2026,11,26,12)});
 const reservation=await meter.reserve({providerId:"openai",promptChars:300,maxOutputTokens:200});
 assert.equal(reservation.allowed,true);assert.ok(reservation.reservationId);
 assert.equal(pool.state.usage[0].status,"reserved");
 const settled=await meter.settle({reservationId:reservation.reservationId,inputTokens:80,outputTokens:120});
 assert.equal(settled.settled,true);assert.equal(settled.overBudget,false);
 assert.equal(pool.state.usage[0].status,"settled");assert.equal(pool.state.usage[0].actual_cost_micro_usd,320);
});
test("rejects requests that exceed daily request, token or cost budgets",async()=>{
 for(const usage of [{requests:5,tokens:0,cost:0},{requests:0,tokens:9990,cost:0},{requests:0,tokens:0,cost:99990}]){
  const meter=createPostgresUsageMeter({pool:fakePool({usage})});
  assert.equal((await meter.reserve({providerId:"openai",promptChars:30,maxOutputTokens:20})).allowed,false);
 }
});
test("releases failed reservations and prevents double settlement",async()=>{
 const pool=fakePool();const meter=createPostgresUsageMeter({pool});
 const r=await meter.reserve({providerId:"openai",promptChars:50,maxOutputTokens:50});
 assert.equal(await meter.release(r.reservationId),true);
 assert.equal((await meter.settle({reservationId:r.reservationId,inputTokens:1,outputTokens:1})).settled,false);
});
test("validates limits and identifiers",async()=>{
 const meter=createPostgresUsageMeter({pool:fakePool()});
 await assert.rejects(meter.reserve({providerId:"../openai",promptChars:10,maxOutputTokens:10}),/safe identifier/);
 await assert.rejects(meter.reserve({providerId:"openai",promptChars:10,maxOutputTokens:50000}),/bounds/);
});
test("owner budget setter requires explicit non-zero caps when enabled",async()=>{
 const meter=createPostgresUsageMeter({pool:fakePool()});
 await assert.rejects(meter.setBudget({providerId:"openai",enabled:true}),/non-zero/);
});
test("actual usage above any daily hard cap automatically suspends provider",async()=>{
 const pool=fakePool({maxTokens:100,maxCost:1000});
 const meter=createPostgresUsageMeter({pool});
 const r=await meter.reserve({providerId:"openai",promptChars:30,maxOutputTokens:20});
 assert.equal(r.allowed,true);
 const settled=await meter.settle({reservationId:r.reservationId,inputTokens:80,outputTokens:80});
 assert.equal(settled.settled,true);assert.equal(settled.overBudget,true);assert.equal(settled.suspended,true);
 assert.equal(pool.state.budget.enabled,false);
 assert.equal((await meter.reserve({providerId:"openai",promptChars:10,maxOutputTokens:10})).allowed,false);
});
test("settled actual usage, not reservation estimate, is charged against later reservations",async()=>{
 const pool=fakePool({maxTokens:320,maxCost:1000});
 const meter=createPostgresUsageMeter({pool});
 const r=await meter.reserve({providerId:"openai",promptChars:30,maxOutputTokens:20});
 await meter.settle({reservationId:r.reservationId,inputTokens:150,outputTokens:150});
 const next=await meter.reserve({providerId:"openai",promptChars:30,maxOutputTokens:20});
 assert.equal(next.allowed,false);
});
