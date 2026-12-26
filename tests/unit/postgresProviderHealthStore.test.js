import test from "node:test";
import assert from "node:assert/strict";
import {createPostgresProviderHealthStore} from "../../server/security/postgresProviderHealthStore.js";
function fakePool(){
 const rows=new Map();
 return {rows,async query(sql,args=[]){
  if(sql.startsWith("SELECT provider_id,status,checked_at,latency_ms,reason")){
   return {rows:[...rows.values()].sort((a,b)=>a.provider_id.localeCompare(b.provider_id)).slice(0,50)};
  }
  if(sql.startsWith("INSERT INTO titan_provider_health")){
   rows.set(args[0],{provider_id:args[0],status:args[1],checked_at:String(args[2]),latency_ms:args[3]===null?null:String(args[3]),reason:args[4],updated_at:String(args[5])});
   return {rows:[]};
  }
  throw new Error("Unexpected SQL");
 }};
}
test("saves and restores provider health snapshots",async()=>{
 const pool=fakePool(),store=createPostgresProviderHealthStore({pool});
 await store.save({providerId:"openai",status:"healthy",checkedAt:1000,latencyMs:12,reason:"ok"});
 assert.deepEqual(await store.loadAll(),[{providerId:"openai",status:"healthy",checkedAt:1000,latencyMs:12,reason:"ok"}]);
});
test("upserts latest health state and accepts nullable latency",async()=>{
 const pool=fakePool(),store=createPostgresProviderHealthStore({pool});
 await store.save({providerId:"gemini",status:"degraded",checkedAt:1000,latencyMs:null,reason:"quota"});
 await store.save({providerId:"gemini",status:"unavailable",checkedAt:2000,latencyMs:5,reason:"network"});
 const [record]=await store.loadAll();assert.equal(record.status,"unavailable");assert.equal(record.checkedAt,2000);
});
test("validates provider IDs, statuses and timestamps",async()=>{
 const store=createPostgresProviderHealthStore({pool:fakePool()});
 await assert.rejects(store.save({providerId:"../openai",status:"healthy",checkedAt:1,latencyMs:1}),/safe identifier/);
 await assert.rejects(store.save({providerId:"openai",status:"secret",checkedAt:1,latencyMs:1}),/status/);
 await assert.rejects(store.save({providerId:"openai",status:"healthy",checkedAt:-1,latencyMs:1}),/checkedAt/);
});
test("requires a PostgreSQL query-capable pool",()=>{
 assert.throws(()=>createPostgresProviderHealthStore({pool:{}}),/pool is required/);
});
