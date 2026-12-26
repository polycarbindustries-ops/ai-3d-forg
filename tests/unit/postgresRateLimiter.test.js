import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresRateLimiter } from "../../server/security/postgresRateLimiter.js";

test("PostgreSQL rate limiter atomically increments a fixed-window bucket and hashes identifiers", async () => {
  const calls = [];
  let count = 0;
  const pool = { async query(sql, params) {
    calls.push({ sql, params });
    if (sql.startsWith("INSERT")) return { rows: [{ request_count: ++count, window_start: params[1] }], rowCount: 1 };
    return { rows: [], rowCount: 3 };
  }};
  const limiter = createPostgresRateLimiter({ pool, keySecret: "a-long-test-key-secret-value" });
  const first = await limiter.consume({ key: "owner:private-id:modelGenerate", maxRequests: 2, windowMs: 60000, now: 120001 });
  const second = await limiter.consume({ key: "owner:private-id:modelGenerate", maxRequests: 2, windowMs: 60000, now: 120002 });
  const third = await limiter.consume({ key: "owner:private-id:modelGenerate", maxRequests: 2, windowMs: 60000, now: 120003 });
  assert.equal(first.allowed, true);
  assert.equal(second.remaining, 0);
  assert.equal(third.allowed, false);
  assert.equal(third.retryAfterMs, 59997);
  assert.equal(calls[0].params[0].length, 64);
  assert.equal(calls[0].params[0].includes("private-id"), false);
  assert.match(calls[0].sql, /ON CONFLICT/);
  assert.equal(await limiter.cleanup(999999), 3);
});

test("PostgreSQL rate limiter rejects invalid policy and unavailable result shapes", async () => {
  const limiter = createPostgresRateLimiter({ pool: { query: async () => ({ rows: [] }) }, keySecret: "a-long-test-key-secret-value" });
  await assert.rejects(limiter.consume({ key: "x", maxRequests: 0, windowMs: 60000 }), /maxRequests/);
  await assert.rejects(limiter.consume({ key: "x", maxRequests: 1, windowMs: 100 }), /windowMs/);
  await assert.rejects(limiter.consume({ key: "x", maxRequests: 1, windowMs: 60000 }), /invalid counter/);
});
