import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresUsageMeter } from "../../server/security/postgresUsageMeter.js";

function fakePool({budget=true,usage={requests:0,tokens:0,cost:0}}={}){
 const state={budget:budget?{provider_id:"openai",enabled:true,max_requests:5,max_tokens:10000,max_cost_micro_usd:100000,input_rate_micro_usd_per_million:1000000,output_rate_micro_usd_per_million:2000000}:null,usage:[],aggregate:usage};
 const client={query:async(sql,args=[])=>{
  if(sql==="BEGIN"||sql==="COMMIT"||sql==="ROLLBACK")return {rows:[]};
  if(sql.includes("SELECT * FROM titan_provider_budgets"))return {rows:state.budget?[state.budget]:[]};
  if(sql.includes("COUNT(*)::bigint AS requests"))return {rows:[state.aggregate]};
  if(sql.includes("INSERT INTO titan_provider_usage")){state.usage.push({reservation_id:args[0],status:"reserved",reserved_tokens:args[3],reserved_cost_micro_usd:args[4],input_rate_micro_usd_per_million:args[5],output_rate_micro_usd_per_million:args[6]});return {rows:[]};}
  if(sql.includes("SELECT * FROM titan_provider_usage"))return {rows:state.usage.filter(x=>x.reservation_id===args[0])};
  if(sql.includes("UPDATE titan_provider_usage SET status='settled'")){const x=state.usage.find(x=>x.reservation_id===args[0]);if(x){x.status="settled";x.input_tokens=args[1];x.output_tokens=args[2];x.actual_cost_micro_usd=args[3];}return {rows:[]};}
  if(sql.includes("UPDATE titan_provider_usage SET status='released'")){const x=state.usage.find(x=>x.reservation_id===args[0]);if(x?.status==="reserved"){x.status="released";return {rowCount:1};}return {rowCount:0};}
  return {rows:[],rowCount:0};
 },release(){}};
 return {state,connect:async()=>client,query:client.query};
}

test("blocks providers without an enabled owner budget",async()=>{
 const pool=fakePool({budget:false});const meter=createPostgresUsageMeter({pool});
 assert.deepEqual(await meter.reserve({providerId:"openai",promptChars:100,maxOutputTokens:100}),{allowed:false,reason:"provider_budget_disabled"});
});
test("reserves budget before inference and settles measured usage",async()=>{
 const pool=fakePool();const meter=createPostgresUsageMeter({pool,clock:()=>Date.UTC(2026,11,26,12)});
 const reservation=await meter.reserve({providerId:"openai",promptChars:300,maxOutputTokens:200});
 assert.equal(reservation.allowed,true);assert.ok(reservation.reservationId);
 assert.equal(pool.state.usage[0].status,"reserved");
 assert.equal(await meter.settle({reservationId:reservation.reservationId,inputTokens:80,outputTokens:120}),true);
 assert.equal(pool.state.usage[0].status,"settled");
 assert.equal(pool.state.usage[0].actual_cost_micro_usd,320);
});
test("rejects requests that exceed daily request, token or cost budgets",async()=>{
 for(const usage of [{requests:5,tokens:0,cost:0},{requests:0,tokens:9990,cost:0},{requests:0,tokens:0,cost:99990}]){
  const meter=createPostgresUsageMeter({pool:fakePool({usage})});
  const result=await meter.reserve({providerId:"openai",promptChars:30,maxOutputTokens:20});
  assert.equal(result.allowed,false);
 }
});
test("releases failed reservations and prevents double settlement",async()=>{
 const pool=fakePool();const meter=createPostgresUsageMeter({pool});
 const r=await meter.reserve({providerId:"openai",promptChars:50,maxOutputTokens:50});
 assert.equal(await meter.release(r.reservationId),true);
 assert.equal(await meter.settle({reservationId:r.reservationId,inputTokens:1,outputTokens:1}),false);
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
