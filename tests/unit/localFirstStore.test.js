import test from "node:test";
import assert from "node:assert/strict";
import {cacheEvictionPlan,createQueuedChat,LOCAL_CACHE_LIMIT,LOCAL_ASSET_LIMIT,LOCAL_QUEUE_LIMIT,queueRetryDelayMs} from "../../www/js/localFirstStore.js";

test("local cache evicts least-recently-used entries first",()=>{
  const plan=cacheEvictionPlan([
    {id:"new",bytes:40,lastUsedAt:30},
    {id:"old",bytes:40,lastUsedAt:10},
    {id:"middle",bytes:40,lastUsedAt:20}
  ],30,120);
  assert.deepEqual(plan.evict,["old"]);
  assert.equal(plan.canFit,true);
  assert.equal(plan.remainingBytes,80);
});

test("cache budget rejects one asset larger than the full cache",()=>{
  const plan=cacheEvictionPlan([],LOCAL_CACHE_LIMIT+1);
  assert.equal(plan.canFit,false);
});

test("cache budgets protect Android storage from oversized previews",()=>{
  assert.equal(LOCAL_ASSET_LIMIT,12*1024*1024);
  assert.equal(LOCAL_CACHE_LIMIT,24*1024*1024);
  assert.equal(LOCAL_QUEUE_LIMIT,100);
});

test("queued chat snapshots only bounded role/content messages",()=>{
  const messages=Array.from({length:25},(_,i)=>({role:i%2?"assistant":"user",content:"m".repeat(5000)}));
  const item=createQueuedChat("conversation-1",messages);
  assert.equal(item.conversationId,"conversation-1");
  assert.equal(item.messages.length,20);
  assert.ok(item.messages.every(m=>m.content.length<=4000));
  assert.ok(item.id.length>5);
});

test("offline queue backoff increases exponentially and is capped",()=>{
  assert.equal(queueRetryDelayMs(0),10000);
  assert.equal(queueRetryDelayMs(1),20000);
  assert.equal(queueRetryDelayMs(2),40000);
  assert.equal(queueRetryDelayMs(10),300000);
  assert.equal(queueRetryDelayMs(999),300000);
});

test("queued chat retains a caller-supplied idempotency key across retries",()=>{
  const first=createQueuedChat("conversation-1",[{role:"user",content:"hello"}],"queue-key-stable-01");
  const retry=createQueuedChat("conversation-1",[{role:"user",content:"hello"}],first.id);
  assert.equal(first.id,"queue-key-stable-01");
  assert.equal(retry.id,first.id);
  assert.throws(()=>createQueuedChat("conversation-1",[],"bad"),/Invalid queue idempotency key/);
});
