import test from "node:test";
import assert from "node:assert/strict";
import {createIdempotencyRegistry} from "../../server/security/idempotency.js";

test("concurrent retries with the same key execute once and share result",async()=>{
  const registry=createIdempotencyRegistry();
  let calls=0,release;
  const gate=new Promise(resolve=>{release=resolve;});
  const operation=async()=>{calls++;await gate;return {status:200,body:{text:"ok"}};};
  const first=registry.run("queue-key-0001","fingerprint-a",operation);
  const second=registry.run("queue-key-0001","fingerprint-a",operation);
  await Promise.resolve();
  assert.equal(calls,1);
  release();
  const [a,b]=await Promise.all([first,second]);
  assert.equal(a.result.status,200);
  assert.equal(b.result.body.text,"ok");
  assert.equal(b.replayed,true);
  assert.equal(calls,1);
});

test("completed successful request is replayed without executing again",async()=>{
  const registry=createIdempotencyRegistry();
  let calls=0;
  const operation=async()=>({status:200,body:{count:++calls}});
  await registry.run("queue-key-0002","same",operation);
  const replay=await registry.run("queue-key-0002","same",operation);
  assert.deepEqual(replay.result.body,{count:1});
  assert.equal(replay.replayed,true);
  assert.equal(calls,1);
});

test("same idempotency key with different payload returns conflict",async()=>{
  const registry=createIdempotencyRegistry();
  await registry.run("queue-key-0003","payload-one",async()=>({status:200,body:{ok:true}}));
  const conflict=await registry.run("queue-key-0003","payload-two",async()=>({status:200,body:{ok:true}}));
  assert.equal(conflict.result.status,409);
});

test("transient failure is not cached so a later retry can recover",async()=>{
  const registry=createIdempotencyRegistry();
  let calls=0;
  const operation=async()=>({status:++calls===1?503:200,body:{attempt:calls}});
  const failed=await registry.run("queue-key-0004","same",operation);
  const recovered=await registry.run("queue-key-0004","same",operation);
  assert.equal(failed.result.status,503);
  assert.equal(recovered.result.status,200);
  assert.equal(calls,2);
});

test("malformed keys are rejected and completed entries expire",async()=>{
  let now=100;
  const registry=createIdempotencyRegistry({ttlMs:10,maxEntries:10,now:()=>now});
  const invalid=await registry.run("bad","fp",async()=>({status:200,body:{}}));
  assert.equal(invalid.result.status,400);
  await registry.run("queue-key-0005","fp",async()=>({status:200,body:{ok:true}}));
  now=111;
  let calls=0;
  await registry.run("queue-key-0005","fp",async()=>({status:200,body:{calls:++calls}}));
  assert.equal(calls,1);
});

test("concurrent same-key different-payload request conflicts while first is in flight",async()=>{
  const registry=createIdempotencyRegistry();
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const first=registry.run("queue-key-race-01","payload-a",async()=>{await gate;return {status:200,body:{ok:true}};});
  await Promise.resolve();
  const conflict=await registry.run("queue-key-race-01","payload-b",async()=>({status:200,body:{unexpected:true}}));
  assert.equal(conflict.result.status,409);
  release();
  await first;
});
