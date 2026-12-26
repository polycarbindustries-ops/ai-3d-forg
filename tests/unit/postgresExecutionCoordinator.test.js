import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresExecutionCoordinator } from "../../server/security/postgresExecutionCoordinator.js";

function makePool() {
 const state={stopped:false,reason:null,grants:new Set(["grant-1"]),leases:new Map()};
 function execute(sql,p=[]) {
  if(sql==="BEGIN"||sql==="COMMIT"||sql==="ROLLBACK")return {rows:[],rowCount:0};
  if(sql.includes("UPDATE titan_execution_leases SET state='failed'")) {
   let count=0;for(const l of state.leases.values())if(l.state==="active"&&l.heartbeatAt<p[1]){l.state="failed";l.cancelRequested=true;l.finishedAt=p[0];count++;}
   return {rows:[],rowCount:count};
  }
  if(sql.includes("SELECT stopped FROM titan_emergency_state"))return {rows:[{stopped:state.stopped}],rowCount:1};
  if(sql.includes("SELECT id FROM titan_permission_grants"))return {rows:state.grants.has(p[0])?[{id:p[0]}]:[],rowCount:state.grants.has(p[0])?1:0};
  if(sql.includes("INSERT INTO titan_execution_leases")){state.leases.set(p[0],{id:p[0],grantId:p[1],instanceId:p[2],state:"active",cancelRequested:false,createdAt:p[3],heartbeatAt:p[3]});return {rows:[],rowCount:1};}
  if(sql.includes("UPDATE titan_emergency_state SET stopped=TRUE")){state.stopped=true;state.reason=p[0];return {rows:[],rowCount:1};}
  if(sql.includes("UPDATE titan_execution_leases SET cancel_requested=TRUE")){let n=0;for(const l of state.leases.values())if(l.state==="active"&&!l.cancelRequested){l.cancelRequested=true;n++;}return {rows:[],rowCount:n};}
  if(sql.includes("SELECT cancel_requested,state")){const l=state.leases.get(p[0]);return {rows:l?[{cancel_requested:l.cancelRequested,state:l.state}]:[],rowCount:l?1:0};}
  if(sql.includes("UPDATE titan_execution_leases SET heartbeat_at")){const l=state.leases.get(p[0]);if(!l||l.state!=="active"||l.cancelRequested)return {rows:[],rowCount:0};l.heartbeatAt=p[1];return {rows:[],rowCount:1};}
  if(sql.includes("UPDATE titan_execution_leases SET state=$2")){const l=state.leases.get(p[0]);if(!l||l.state!=="active")return {rows:[],rowCount:0};l.state=p[1];l.finishedAt=p[2];return {rows:[],rowCount:1};}
  if(sql.includes("SELECT COUNT(*)"))return {rows:[{count:[...state.leases.values()].filter(l=>l.state==="active").length}],rowCount:1};
  if(sql.includes("UPDATE titan_emergency_state SET stopped=FALSE")){state.stopped=false;state.reason=null;return {rows:[],rowCount:1};}
  throw new Error("Unexpected SQL: "+sql);
 }
 return {state,async query(sql,p){return execute(sql,p);},async connect(){return {query:async(sql,p)=>execute(sql,p),release(){}};}};
}
test("admission, stop and cancellation are shared across coordinator instances",async()=>{
 const pool=makePool(),a=createPostgresExecutionCoordinator({pool,instanceId:"instance-a",clock:()=>1000}),b=createPostgresExecutionCoordinator({pool,instanceId:"instance-b",clock:()=>1000});
 const admitted=await a.admit({grantId:"grant-1",now:1000});
 assert.equal(admitted.allowed,true);
 assert.equal(await b.isCancellationRequested(admitted.executionId),false);
 const stopped=await b.activateStop("owner stop",2000);
 assert.equal(stopped.cancellationRequests,1);
 assert.equal(await a.isCancellationRequested(admitted.executionId),true);
 assert.equal((await a.admit({grantId:"grant-1",now:2100})).reason,"emergency-stop-active");
 assert.equal((await b.resetStop()).allowed,false);
 await a.finish(admitted.executionId,"cancelled",2200);
 assert.equal((await b.resetStop()).allowed,true);
 assert.equal((await a.admit({grantId:"grant-1",now:2300})).allowed,true);
});
test("admission rechecks the grant inside its transaction",async()=>{
 const pool=makePool(),coordinator=createPostgresExecutionCoordinator({pool});
 pool.state.grants.clear();
 assert.deepEqual(await coordinator.admit({grantId:"revoked-grant",now:1000}),{allowed:false,reason:"permission-no-longer-active"});
 assert.equal(pool.state.leases.size,0);
});
test("database failures reject and roll back admission",async()=>{
 let rolledBack=false;
 const pool={async connect(){return {async query(sql){if(sql==="ROLLBACK")rolledBack=true;if(sql.includes("SELECT stopped"))throw new Error("database offline");return {rows:[]};},release(){}};}};
 const coordinator=createPostgresExecutionCoordinator({pool});
 await assert.rejects(coordinator.admit({grantId:"grant-1"}),/database offline/);
 assert.equal(rolledBack,true);
});
test("stale leases are marked failed and cannot block stop reset forever",async()=>{
 const pool=makePool(),coordinator=createPostgresExecutionCoordinator({pool,clock:()=>50000,leaseTimeoutMs:10000});
 const admitted=await coordinator.admit({grantId:"grant-1",now:1000});
 assert.equal(admitted.allowed,true);
 assert.equal(await coordinator.reapStale(50000),1);
 assert.equal(await coordinator.isCancellationRequested(admitted.executionId),true);
 assert.equal((await coordinator.resetStop()).allowed,true);
});
test("rejects invalid pool and lease timeout",()=>{
 assert.throws(()=>createPostgresExecutionCoordinator({pool:{query(){}}}),/connect/);
 assert.throws(()=>createPostgresExecutionCoordinator({pool:{connect(){}},leaseTimeoutMs:1000}),/leaseTimeoutMs/);
});

test("global active execution ceiling is enforced across coordinator instances",async()=>{
 const pool=makePool();
 const a=createPostgresExecutionCoordinator({pool,instanceId:"a",maxActiveExecutions:1,clock:()=>1000});
 const b=createPostgresExecutionCoordinator({pool,instanceId:"b",maxActiveExecutions:1,clock:()=>1000});
 const first=await a.admit({grantId:"grant-1",now:1000});
 assert.equal(first.allowed,true);
 assert.deepEqual(await b.admit({grantId:"grant-1",now:1000}),{allowed:false,reason:"execution-capacity-exceeded"});
 await a.finish(first.executionId,"finished",1100);
 assert.equal((await b.admit({grantId:"grant-1",now:1200})).allowed,true);
});
test("execution concurrency ceiling must be a bounded positive integer",()=>{
 assert.throws(()=>createPostgresExecutionCoordinator({pool:{connect(){}},maxActiveExecutions:0}),/maxActiveExecutions/);
});
