import { createHash, randomUUID } from "node:crypto";

const OWNER_HASH = /^[a-f0-9]{64}$/;
const INSERT_HISTORY = `INSERT INTO titan_market_research_history
(id, owner_key_hash, request_id, query_text, report_json, source_ids, evidence_level, expires_at)
VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)
RETURNING id, request_id, created_at, expires_at`;
const CONSUME_QUOTA = `INSERT INTO titan_market_research_quota
(owner_key_hash, window_start, request_count, updated_at)
VALUES ($1,$2,1,NOW())
ON CONFLICT (owner_key_hash, window_start) DO UPDATE SET
request_count = titan_market_research_quota.request_count + 1,
updated_at = NOW()
WHERE titan_market_research_quota.request_count < $3
RETURNING request_count`;

function validOwnerHash(value) {
  if (typeof value !== "string" || !OWNER_HASH.test(value)) throw new TypeError("A SHA-256 owner key hash is required.");
  return value;
}
function validWindow(now, windowMs) {
  if (!Number.isSafeInteger(now) || now < 0) throw new TypeError("now is invalid.");
  if (!Number.isSafeInteger(windowMs) || windowMs < 60000 || windowMs > 86400000) throw new TypeError("windowMs is invalid.");
  return Math.floor(now / windowMs) * windowMs;
}

export function hashMarketResearchOwner(ownerId, secret) {
  if (typeof ownerId !== "string" || !ownerId.trim() || ownerId.length > 256) throw new TypeError("Authenticated owner ID is required.");
  if (typeof secret !== "string" || secret.length < 16) throw new TypeError("Owner hash secret must be at least 16 characters.");
  return createHash("sha256").update(secret).update("\0").update(ownerId).digest("hex");
}

export function createPostgresMarketResearchStore({ pool, clock = () => Date.now(), defaultRetentionDays = 30 } = {}) {
  if (!pool || typeof pool.query !== "function") throw new TypeError("A PostgreSQL pool with query() is required.");
  if (!Number.isSafeInteger(defaultRetentionDays) || defaultRetentionDays < 1 || defaultRetentionDays > 365) throw new TypeError("Retention days must be between 1 and 365.");
  return Object.freeze({
    async consumeQuota({ ownerKeyHash, maxRequests = 20, windowMs = 3600000, now = clock() } = {}) {
      const owner = validOwnerHash(ownerKeyHash);
      const windowStart = validWindow(now, windowMs);
      if (!Number.isSafeInteger(maxRequests) || maxRequests < 1 || maxRequests > 1000) throw new TypeError("maxRequests is invalid.");
      const result = await pool.query(CONSUME_QUOTA, [owner, windowStart, maxRequests]);
      const count = Number(result.rows?.[0]?.request_count);
      if (!Number.isSafeInteger(count) || count < 1) return Object.freeze({ allowed: false, limit: maxRequests, remaining: 0, retryAfterMs: windowStart + windowMs - now });
      return Object.freeze({ allowed: true, limit: maxRequests, remaining: Math.max(0, maxRequests - count), retryAfterMs: 0 });
    },
    async saveResearch({ ownerKeyHash, requestId = randomUUID(), query, report, sourceIds = [], evidenceLevel = "unknown", retentionDays = defaultRetentionDays } = {}) {
      const owner = validOwnerHash(ownerKeyHash);
      if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) throw new TypeError("requestId must be a UUID.");
      if (typeof query !== "string" || query.trim().length < 2 || query.trim().length > 100) throw new TypeError("Research query must be 2–100 characters.");
      if (!report || typeof report !== "object" || Array.isArray(report)) throw new TypeError("A report object is required.");
      if (!Array.isArray(sourceIds) || sourceIds.length > 20 || sourceIds.some(x => typeof x !== "string" || x.length > 80)) throw new TypeError("sourceIds must be a bounded string array.");
      if (!["low","medium","high","unknown"].includes(evidenceLevel)) throw new TypeError("evidenceLevel is invalid.");
      if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 365) throw new TypeError("retentionDays must be between 1 and 365.");
      const id = randomUUID();
      const expiresAt = new Date(clock() + retentionDays * 86400000);
      const result = await pool.query(INSERT_HISTORY, [id, owner, requestId, query.trim(), JSON.stringify(report), [...new Set(sourceIds)], evidenceLevel, expiresAt]);
      return Object.freeze({ ...result.rows[0], id, requestId, expiresAt: expiresAt.toISOString() });
    },
    async listResearch({ ownerKeyHash, limit = 20, before = null } = {}) {
      const owner = validOwnerHash(ownerKeyHash);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new TypeError("limit must be between 1 and 100.");
      if (before !== null && (typeof before !== "string" || !Number.isFinite(Date.parse(before)))) throw new TypeError("before must be an ISO date.");
      const result = await pool.query(
        `SELECT id, request_id, query_text, report_json, source_ids, evidence_level, created_at, expires_at
         FROM titan_market_research_history
         WHERE owner_key_hash = $1 AND expires_at > NOW() AND ($2::timestamptz IS NULL OR created_at < $2::timestamptz)
         ORDER BY created_at DESC LIMIT $3`, [owner, before, limit]
      );
      return result.rows;
    },
    async deleteExpired(now = new Date(clock())) {
      if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError("A valid cleanup date is required.");
      const result = await pool.query("DELETE FROM titan_market_research_history WHERE expires_at <= $1", [now]);
      return result.rowCount || 0;
    }
  });
}
