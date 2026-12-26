import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresJobQueue, createJobWorker } from "../../server/jobs/postgresJobQueue.js";

function fakePool() {
 const state={stopped:false,jobs:new Map(),keys:new Map()};
 function query(sql,p=[]) {
  if(sql==="BEGIN"||sql==="COMMIT"||sql==="ROLLBACK")return {rows:[],rowCount:0};
  if(sql.includes("SELECT stopped"))return {rows:[{stopped:state.stopped}],rowCount:1};
  if(sql.includes("INSERT INTO titan_jobs")) {
   const key=p[5]; if(key&&state.keys.has(key))return {rows:[],rowCount:0};
   const row={id:p[0],job_type:p[1],payload:JSON.parse(p[2]),state:"queued",attempts:0,max_attempts:p[3],available_at:p[4],idempotency_key:key,lease_owner:null,lease_expires_at:null,cancel_requested:false,result:null,error:null,created_at:p[4],updated_at:p[4]};
   state.jobs.set(row.id,row);if(key)state.keys.set(key,row.id);return {rows:[row],rowCount:1};
  }
  if(sql.includes("SELECT * FROM titan_jobs WHERE idempotency_key")){const id=state.keys.get(p[0]);return {rows:id?[state.jobs.get(id)]:[],rowCount:id?1:0};}
  if(sql.includes("SELECT * FROM titan_jobs WHERE id=")){const row=state.jobs.get(p[0]);return {rows:row?[row]:[],rowCount:row?1:0};}
  if(sql.includes("WITH candidate AS")){const row=[...state.jobs.values()].filter(j=>["queued","retry_wait"].includes(j.state)&&j.available_at<=p[0]&&!j.cancel_requested).sort((a,b)=>a.available_at-b.available_at||a.created_at-b.created_at)[0];if(!row)return {rows:[],rowCount:0};Object.assign(row,{state:"running",attempts:row.attempts+1,lease_owner:p[1],lease_expires_at:p[0]+p[2],updated_at:p[0]});return {rows:[row],rowCount:1};}
  if(sql.includes("UPDATE titan_jobs SET lease_expires_at")){const j=state.jobs.get(p[0]);if(!j||j.state!=="running"||j.lease_owner!==p[1]||j.cancel_requested)return {rows:[],rowCount:0};j.lease_expires_at=p[2]+p[3];return {rows:[],rowCount:1};}
  if(sql.includes("SELECT state,cancel_requested,lease_owner")){const j=state.jobs.get(p[0]);return {rows:j?[{state:j.state,cancel_requested:j.cancel_requested,lease_owner:j.lease_owner}]:[],rowCount:j?1:0};}
  if(sql.includes("UPDATE titan_jobs SET cancel_requested")){const j=state.jobs.get(p[0]);if(!j||!["queued","retry_wait","running"].includes(j.state))return {rows:[],rowCount:0};j.cancel_requested=true;if(j.state!=="running")j.state="cancelled";return {rows:[],rowCount:1};}
  if(sql.includes("UPDATE titan_jobs SET state='succeeded'")){const j=state.jobs.get(p[0]);if(!j||j.state!=="running"||j.lease_owner!==p[1]||j.cancel_requested)return {rows:[],rowCount:0};Object.assign(j,{state:"succeeded",result:JSON.parse(p[2]),lease_owner:null,lease_expires_at:null,updated_at:p[3]});return {rows:[],rowCount:1};}
  if(sql.includes("SELECT attempts,max_attempts,cancel_requested")){const j=state.jobs.get(p[0]);return {rows:j&&j.state==="running"&&j.lease_owner===p[1]?[{attempts:j.attempts,max_attempts:j.max_attempts,cancel_requested:j.cancel_requested}]:[],rowCount:j?1:0};}
  if(sql.includes("UPDATE titan_jobs SET state=$3")){const j=state.jobs.get(p[0]);Object.assign(j,{state:p[2],available_at:p[3],error:p[4],lease_owner:null,lease_expires_at:null,updated_at:p[5]});return {rows:[],rowCount:1};}
  if(sql.includes("UPDATE titan_jobs SET state=CASE WHEN attempts>=max_attempts THEN 'failed'")){let n=0;for(const j of state.jobs.values())if(j.state==="running"&&j.lease_expires_at<p[0]){Object.assign(j,{state:j.attempts>=j.max_attempts?"failed":"retry_wait",lease_owner:null,lease_expires_at:null,cancel_requested:true});n++;}return {rows:[],rowCount:n};}
  if(sql.includes("UPDATE titan_jobs SET state=CASE WHEN attempts>=max_attempts THEN 'failed'"))return {rows:[],rowCount:0};
  throw new Error("Unexpected SQL: "+sql);
 }
 return {state,async query(sql,p){return query(sql,p);},async connect(){return {query:async(sql,p)=>query(sql,p),release(){}};}};
}
test("enqueue is idempotent and duplicate key returns the original job",async()=>{
 const pool=fakePool(),queue=createPostgresJobQueue({pool,clock:()=>1000});
 const first=await queue.enqueue({type:"render",payload:{prompt:"tree"},idempotencyKey:"request-1"});
 const second=await queue.enqueue({type:"render",payload:{prompt:"different"},idempotencyKey:"request-1"});
 assert.equal(first.created,true);assert.equal(second.created,false);assert.equal(first.job.id,second.job.id);
});
test("claim is atomic in the queue transaction and blocked by Emergency Stop",async()=>{
 const pool=fakePool(),queue=createPostgresJobQueue({pool,clock:()=>1000});
 const created=await queue.enqueue({type:"render"});
 pool.state.stopped=true;
 assert.equal(await queue.isEmergencyStopActive(),true);
 assert.equal(await queue.claim({workerId:"worker-a",now:1000}),null);
 pool.state.stopped=false;
 const job=await queue.claim({workerId:"worker-a",now:1000});
 assert.equal(job.id,created.job.id);assert.equal(job.state,"running");assert.equal(job.attempts,1);
});
test("worker executes exactly one job and persists result",async()=>{
 const pool=fakePool(),queue=createPostgresJobQueue({pool,clock:()=>1000});
 const created=await queue.enqueue({type:"sum",payload:{a:2,b:3}});
 const worker=createJobWorker({queue,workerId:"worker-a",clock:()=>1000,pollMs:250,handlers:{sum:async p=>({value:p.a+p.b})}});
 const result=await worker.runOnce();
 assert.equal(result.jobId,created.job.id);assert.equal(result.state,"succeeded");
 assert.deepEqual((await queue.get(created.job.id)).result,{value:5});
});
test("queued jobs can be cancelled and never claimed",async()=>{
 const pool=fakePool(),queue=createPostgresJobQueue({pool,clock:()=>1000});
 const created=await queue.enqueue({type:"render"});
 assert.equal(await queue.requestCancel(created.job.id),true);
 assert.equal(await queue.claim({workerId:"worker-a",now:1000}),null);
 assert.equal((await queue.get(created.job.id)).state,"cancelled");
});
test("payload and configuration bounds are enforced",async()=>{
 const pool=fakePool(),queue=createPostgresJobQueue({pool,maxPayloadBytes:20});
 await assert.rejects(queue.enqueue({type:"render",payload:{text:"this payload is too long"}}),/256 KiB|configured limit/);
 assert.throws(()=>createPostgresJobQueue({pool,leaseMs:100}),/leaseMs/);
 assert.throws(()=>createPostgresJobQueue({pool,maxAttempts:99}),/maxAttempts/);
});
