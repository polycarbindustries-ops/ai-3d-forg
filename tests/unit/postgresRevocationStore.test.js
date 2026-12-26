import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresRevocationStore } from "../../server/security/postgresRevocationStore.js";

function sharedFakePool(state) {
  return {
    async query(sql, params) {
      if (sql.startsWith("INSERT INTO titan_revoked_tokens")) {
        const [id, expiry] = params;
        state.set(id, Math.max(state.get(id) || 0, expiry));
        return { rowCount: 1, rows: [] };
      }
      if (sql.startsWith("SELECT 1 FROM titan_revoked_tokens")) {
        const [id, now] = params;
        return { rows: state.get(id) > now ? [{ "?column?": 1 }] : [] };
      }
      if (sql.startsWith("DELETE FROM titan_revoked_tokens")) {
        const [now] = params;
        let rowCount = 0;
        for (const [id, expiry] of state) {
          if (expiry <= now) { state.delete(id); rowCount++; }
        }
        return { rowCount, rows: [] };
      }
      throw new Error("Unexpected SQL");
    }
  };
}

test("revocation persists across adapter instances sharing the database", async () => {
  const state = new Map();
  const pool = sharedFakePool(state);
  const first = createPostgresRevocationStore({ pool, clock: () => 1_800_000_000_000 });
  const second = createPostgresRevocationStore({ pool, clock: () => 1_800_000_000_000 });
  await first.revoke("session-1", 1_800_000_300);
  assert.equal(await second.isRevoked("session-1"), true);
});

test("expiry cleanup removes only expired rows", async () => {
  const state = new Map();
  const pool = sharedFakePool(state);
  let now = 1_800_000_000_000;
  const store = createPostgresRevocationStore({ pool, clock: () => now });
  await store.revoke("expired", 1_799_999_999);
  await store.revoke("active", 1_800_000_300);
  assert.equal(await store.purge(), 1);
  assert.equal(await store.isRevoked("expired"), false);
  assert.equal(await store.isRevoked("active"), true);
  now += 400_000;
  assert.equal(await store.isRevoked("active"), false);
});

test("database failures propagate so authentication can fail closed", async () => {
  const store = createPostgresRevocationStore({
    pool: { query: async () => { throw new Error("database unavailable"); } }
  });
  await assert.rejects(store.isRevoked("session"), /database unavailable/);
  await assert.rejects(store.revoke("session", 1_800_000_300), /database unavailable/);
});

test("validates identifiers, expiry and database adapter", async () => {
  assert.throws(() => createPostgresRevocationStore({ pool: {} }), /query pool/);
  const store = createPostgresRevocationStore({ pool: sharedFakePool(new Map()) });
  await assert.rejects(store.revoke("", 100), /token ID/);
  await assert.rejects(store.revoke("x", -1), /expiry/);
});
