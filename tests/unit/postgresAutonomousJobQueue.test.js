import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresAutonomousJobQueue } from "../../server/security/postgresAutonomousJobQueue.js";

const owner = "a".repeat(64);
function mockPool(rows = [{ id:"job-1", state:"queued" }]) {
  const calls=[];
  return { calls, async query(sql, values) { calls.push({sql,values}); return {rows}; } };
}

test("enqueue validates owner, idempotency, payload, attempts and protected actions", async () => {
  const pool=mockPool();
  const queue=createPostgresAutonomousJobQueue({pool,clock:()=>1000});
  await queue.enqueue({ownerKeyHash:owner,idempotencyKey:"task-1",taskType:"research",payload:{action:"draft_code"},maxAttempts:3});
  assert.match(pool.calls[0].sql,/ON CONFLICT \(owner_key_hash, idempotency_key\)/);
  await assert.rejects(queue.enqueue({ownerKeyHash:"bad",idempotencyKey:"x",taskType:"research",payload:{}}),/owner hash/);
  await assert.rejects(queue.enqueue({ownerKeyHash:owner,idempotencyKey:"x",taskType:"research",payload:{action:"production_deploy"}}),/Protected actions/);
  await assert.rejects(queue.enqueue({ownerKeyHash:owner,idempotencyKey:"x",taskType:"research",payload:{x:"a".repeat(70000)}}),/64 KiB/);
});

test("claim uses atomic SKIP LOCKED leasing and bounded worker identity", async () => {
  const pool=mockPool([{id:"job-1",attempts:1}]);
  const queue=createPostgresAutonomousJobQueue({pool,clock:()=>1000});
  const job=await queue.claimNext({workerId:"worker-a"});
  assert.equal(job.id,"job-1");
  assert.match(pool.calls[0].sql,/FOR UPDATE SKIP LOCKED/);
  await assert.rejects(queue.claimNext({workerId:""}),/workerId/);
});

test("heartbeat, completion and failure require the current unexpired worker lease", async () => {
  const pool=mockPool([{id:"job-1",state:"running"}]);
  const queue=createPostgresAutonomousJobQueue({pool,clock:()=>2000});
  assert.equal((await queue.heartbeat({jobId:"job-1",workerId:"worker-a"})).id,"job-1");
  assert.equal((await queue.complete({jobId:"job-1",workerId:"worker-a",result:{ok:true}})).state,"running");
  assert.equal((await queue.fail({jobId:"job-1",workerId:"worker-a",errorCode:"provider.timeout"})).id,"job-1");
  assert.match(pool.calls[1].sql,/lease_expires_at>\$4/);
  assert.match(pool.calls[2].sql,/lease_expires_at>\$3/);
  assert.match(pool.calls[3].sql,/attempts >= max_attempts/);
});

test("returns null when no queue row can be claimed or lease owner no longer matches", async () => {
  const pool=mockPool([]);
  const queue=createPostgresAutonomousJobQueue({pool,clock:()=>1000});
  assert.equal(await queue.claimNext({workerId:"worker-a"}),null);
  assert.equal(await queue.complete({jobId:"job-1",workerId:"worker-b",result:{}}),null);
});
