import test from "node:test";
import assert from "node:assert/strict";
import {createPostgresCircuitBreakerStore} from "../../server/security/postgresCircuitBreakerStore.js";
function fakePool(){
 const rows=new Map();
 const client={release(){},async query(sql,args=[]){
  if(["BEGIN","COMMIT","ROLLBACK"].includes(sql))return {rows:[]};
  if(sql.includes("INSERT INTO titan_provider_circuits")&&sql.includes("ON CONFLICT(provider_id) DO NOTHING")){if(!rows.has(args[0]))rows.set(args[0],{provider_id:args[0],failures:0,open_until:0,updated_at:args[1]});return {rows:[]};}
  if(sql.includes("SELECT failures FROM titan_provider_circuits")){const r=rows.get(args[0]);return {rows:r?[{failures:r.failures}]:[]};}
  if(sql.startsWith("UPDATE titan_provider_circuits")){const r=rows.get(args[0]);if(r)Object.assign(r,{failures:args[1],open_until:args[2],updated_at:args[3]});return {rows:[]};}
  return {rows:[]};
 }};
 return {rows,connect:async()=>client,async query(sql,args=[]){
  if(sql.includes("SELECT provider_id,failures,open_until,updated_at FROM titan_provider_circuits WHERE")){const r=rows.get(args[0]);return {rows:r?[r]:[]};}
  if(sql.includes("INSERT INTO titan_provider_circuits")&&sql.includes("ON CONFLICT(provider_id) DO UPDATE")){const r=rows.get(args[0])||{provider_id:args[0]};Object.assign(r,{failures:0,open_until:0,updated_at:args[1]});rows.set(args[0],r);return {rows:[]};}
  if(sql.includes("SELECT provider_id,failures,open_until,updated_at FROM titan_provider_circuits ORDER"))return {rows:[...rows.values()]};
  return {rows:[]};
 }};
}
test("persistent failures open a circuit after the configured threshold",async()=>{
 let now=10000;const pool=fakePool(),store=createPostgresCircuitBreakerStore({pool,clock:()=>now});
 assert.equal(await store.isOpen("openai"),false);
 assert.equal((await store.recordFailure("openai",{failureThreshold:2,cooldownMs:5000})).circuitOpen,false);
 const state=await store.recordFailure("openai",{failureThreshold:2,cooldownMs:5000});
 assert.equal(state.circuitOpen,true);assert.equal(await store.isOpen("openai"),true);
 now+=5001;assert.equal(await store.isOpen("openai"),false);
});
test("success resets persistent failures and cooldown",async()=>{
 const pool=fakePool(),store=createPostgresCircuitBreakerStore({pool,clock:()=>20000});
 await store.recordFailure("gemini");await store.recordSuccess("gemini");
 assert.deepEqual(await store.getState("gemini"),{providerId:"gemini",failures:0,openUntil:0,updatedAt:20000});
});
test("lists provider circuit state without exposing secrets",async()=>{
 const store=createPostgresCircuitBreakerStore({pool:fakePool(),clock:()=>1});
 await store.recordFailure("openai");const list=await store.list();
 assert.equal(list[0].providerId,"openai");assert.equal("apiKey" in list[0],false);
});
test("validates provider IDs and policy bounds",async()=>{
 const store=createPostgresCircuitBreakerStore({pool:fakePool()});
 await assert.rejects(store.getState("../openai"),/safe identifier/);
 await assert.rejects(store.recordFailure("openai",{failureThreshold:0}),/bounds/);
});
