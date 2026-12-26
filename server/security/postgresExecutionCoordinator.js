import { randomUUID } from "node:crypto";

const INSERT_LEASE = `INSERT INTO titan_execution_leases
(id, grant_id, instance_id, state, cancel_requested, created_at, heartbeat_at, finished_at)
VALUES ($1,$2,$3,'active',FALSE,$4,$4,NULL)`;
const SELECT_GRANT = `SELECT id FROM titan_permission_grants
WHERE id=$1 AND revoked_at IS NULL AND expires_at>$2 FOR SHARE`;
const SELECT_STOP = `SELECT stopped FROM titan_emergency_state WHERE id=1 FOR UPDATE`;
const ACTIVATE_STOP = `UPDATE titan_emergency_state SET stopped=TRUE,reason=$1,stopped_at=$2 WHERE id=1`;
const REQUEST_CANCEL = `UPDATE titan_execution_leases SET cancel_requested=TRUE
WHERE state='active' AND cancel_requested=FALSE`;
const CHECK_CANCEL = `SELECT cancel_requested,state FROM titan_execution_leases WHERE id=$1`;
const HEARTBEAT = `UPDATE titan_execution_leases SET heartbeat_at=$2
WHERE id=$1 AND state='active' AND cancel_requested=FALSE`;
const FINISH = `UPDATE titan_execution_leases SET state=$2,finished_at=$3
WHERE id=$1 AND state='active'`;
const ACTIVE_COUNT = `SELECT COUNT(*)::int AS count FROM titan_execution_leases WHERE state='active'`;
const RESET_STOP = `UPDATE titan_emergency_state SET stopped=FALSE,reason=NULL,stopped_at=NULL WHERE id=1`;
const REAP_STALE = "UPDATE titan_execution_leases SET state='failed',finished_at=$1,cancel_requested=TRUE WHERE state='active' AND heartbeat_at<$2";

async function withTransaction(pool, work) {
 const client=await pool.connect();
 try {
  await client.query("BEGIN");
  const result=await work(client);
  await client.query("COMMIT");
  return result;
 } catch(error) {
  try { await client.query("ROLLBACK"); } catch {}
  throw error;
 } finally { client.release(); }
}

export function createPostgresExecutionCoordinator({pool,instanceId=randomUUID(),clock=()=>Date.now(),leaseTimeoutMs=30000,maxActiveExecutions=8}={}) {
 if(!pool||typeof pool.connect!=="function") throw new TypeError("A PostgreSQL pool with connect() is required.");
 if(typeof instanceId!=="string"||!instanceId.trim()||instanceId.length>160) throw new TypeError("instanceId must be a non-empty value up to 160 characters.");
 if(!Number.isFinite(leaseTimeoutMs)||leaseTimeoutMs<5000) throw new TypeError("leaseTimeoutMs must be at least 5000 milliseconds.");
 if(!Number.isSafeInteger(maxActiveExecutions)||maxActiveExecutions<1||maxActiveExecutions>1000) throw new TypeError("maxActiveExecutions must be between 1 and 1000.");
 return Object.freeze({
  async admit({grantId,now=clock()}={}) {
   if(typeof grantId!=="string"||!grantId) throw new TypeError("grantId is required.");
   return withTransaction(pool,async client=>{
    const latch=await client.query(SELECT_STOP);
    await client.query(REAP_STALE,[now,now-leaseTimeoutMs]);
    if(latch.rows?.[0]?.stopped) return {allowed:false,reason:"emergency-stop-active"};
    const grant=await client.query(SELECT_GRANT,[grantId,now]);
    if(!grant.rows?.length) return {allowed:false,reason:"permission-no-longer-active"};
    const active=await client.query(ACTIVE_COUNT);
    if(Number(active.rows?.[0]?.count||0)>=maxActiveExecutions) return {allowed:false,reason:"execution-capacity-exceeded"};
    const executionId=randomUUID();
    await client.query(INSERT_LEASE,[executionId,grantId,instanceId,now]);
    return {allowed:true,executionId,instanceId};
   });
  },
  async activateStop(reason,at=clock()) {
   return withTransaction(pool,async client=>{
    await client.query(SELECT_STOP);
    await client.query(ACTIVATE_STOP,[String(reason).slice(0,240),at]);
    const result=await client.query(REQUEST_CANCEL);
    return {stopped:true,cancellationRequests:result.rowCount||0};
   });
  },
  async reapStale(at=clock()) {
   const result=await pool.query(REAP_STALE,[at,at-leaseTimeoutMs]);
   return result.rowCount||0;
  },
  async isCancellationRequested(executionId) {
   const result=await pool.query(CHECK_CANCEL,[executionId]);
   const row=result.rows?.[0];
   return !row || row.state!=="active" || row.cancel_requested===true;
  },
  async heartbeat(executionId,at=clock()) {
   const result=await pool.query(HEARTBEAT,[executionId,at]);
   return result.rowCount===1;
  },
  async finish(executionId,state="finished",at=clock()) {
   if(!["finished","cancelled","failed"].includes(state)) throw new TypeError("Invalid terminal execution state.");
   const result=await pool.query(FINISH,[executionId,state,at]);
   return result.rowCount===1;
  },
  async resetStop() {
   return withTransaction(pool,async client=>{
    const now=clock();
    await client.query(SELECT_STOP);
    await client.query(REAP_STALE,[now,now-leaseTimeoutMs]);
    const active=await client.query(ACTIVE_COUNT);
    if(Number(active.rows?.[0]?.count||0)>0) return {allowed:false,reason:"active-executions-must-finish"};
    await client.query(RESET_STOP);
    return {allowed:true};
   });
  }
 });
}
