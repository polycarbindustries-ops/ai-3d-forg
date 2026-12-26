import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresMarketResearchStore, hashMarketResearchOwner } from "../../server/security/postgresMarketResearchStore.js";

test("owner identifiers are hashed and never returned as raw identifiers", () => {
  const hash = hashMarketResearchOwner("owner-123", "a-long-test-secret-for-owner-hash");
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash.includes("owner-123"), false);
});

test("market research quota is atomic and fails closed when exhausted", async () => {
  let count = 0; const calls=[];
  const store=createPostgresMarketResearchStore({pool:{async query(sql,params){calls.push({sql,params}); if(sql.includes("INSERT INTO titan_market_research_quota")) return {rows: count < 2 ? [{request_count:++count}] : []}; return {rows:[],rowCount:0};}},clock:()=>120000});
  const ownerKeyHash="a".repeat(64);
  assert.equal((await store.consumeQuota({ownerKeyHash,maxRequests:2})).allowed,true);
  assert.equal((await store.consumeQuota({ownerKeyHash,maxRequests:2})).remaining,0);
  const denied=await store.consumeQuota({ownerKeyHash,maxRequests:2});
  assert.equal(denied.allowed,false);
  assert.match(calls[0].sql,/ON CONFLICT/);
  assert.equal(calls[0].params[0],ownerKeyHash);
});

test("research history validates, bounds retention, and scopes queries to owner hash", async () => {
  const calls=[];
  const store=createPostgresMarketResearchStore({pool:{async query(sql,params){calls.push({sql,params});return {rows:[{id:"id",request_id:params[2],created_at:"now",expires_at:params[7]}],rowCount:sql.startsWith("DELETE") ? 0 : 1};}},clock:()=>100000});
  const ownerKeyHash="b".repeat(64);
  await store.saveResearch({ownerKeyHash,requestId:"123e4567-e89b-12d3-a456-426614174000",query:"3D modelling tools",report:{signals:[]},sourceIds:["github","npm"],evidenceLevel:"low"});
  assert.match(calls[0].sql,/INSERT INTO titan_market_research_history/);
  assert.equal(calls[0].params[1],ownerKeyHash);
  await assert.rejects(store.saveResearch({ownerKeyHash,query:"x",report:{}}),/2–100/);
  await assert.rejects(store.saveResearch({ownerKeyHash,query:"valid query",report:{},retentionDays:999}),/retentionDays/);
  await store.listResearch({ownerKeyHash,limit:10});
  assert.match(calls[1].sql,/owner_key_hash = \$1/);
  assert.equal(await store.deleteExpired(new Date(200000)),0);
});

test("store rejects invalid owner hashes and limits", async () => {
  const store=createPostgresMarketResearchStore({pool:{query:async()=>({rows:[]})}});
  await assert.rejects(store.consumeQuota({ownerKeyHash:"raw-owner"}),/SHA-256/);
  await assert.rejects(store.listResearch({ownerKeyHash:"a".repeat(64),limit:1000}),/limit/);
});
