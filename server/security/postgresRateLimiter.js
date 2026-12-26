import { createHash } from "node:crypto";

const CONSUME = `INSERT INTO titan_rate_limit_buckets (bucket_key, window_start, request_count, expires_at)
VALUES ($1,$2,1,$3)
ON CONFLICT (bucket_key) DO UPDATE SET
  window_start = EXCLUDED.window_start,
  request_count = CASE
    WHEN titan_rate_limit_buckets.window_start = EXCLUDED.window_start
      THEN titan_rate_limit_buckets.request_count + 1
    ELSE 1
  END,
  expires_at = EXCLUDED.expires_at
RETURNING request_count, window_start`;
const CLEANUP = "DELETE FROM titan_rate_limit_buckets WHERE expires_at <= $1";

export function createPostgresRateLimiter({ pool, clock = () => Date.now(), keySecret = "titan-rate-limit-v1" } = {}) {
  if (!pool || typeof pool.query !== "function") throw new TypeError("A PostgreSQL pool with query() is required.");
  if (typeof keySecret !== "string" || keySecret.length < 16) throw new TypeError("Rate-limit key secret must be at least 16 characters.");
  return Object.freeze({
    async consume({ key, maxRequests, windowMs, now = clock() } = {}) {
      if (typeof key !== "string" || !key.trim() || key.length > 512) throw new TypeError("A bounded rate-limit key is required.");
      if (!Number.isSafeInteger(maxRequests) || maxRequests < 1 || maxRequests > 100000) throw new TypeError("maxRequests is invalid.");
      if (!Number.isSafeInteger(windowMs) || windowMs < 1000 || windowMs > 86400000) throw new TypeError("windowMs is invalid.");
      if (!Number.isSafeInteger(now) || now < 0) throw new TypeError("now is invalid.");
      const bucketKey = createHash("sha256").update(keySecret).update("\0").update(key).digest("hex");
      const windowStart = Math.floor(now / windowMs) * windowMs;
      const result = await pool.query(CONSUME, [bucketKey, windowStart, windowStart + windowMs * 2]);
      const count = Number(result.rows?.[0]?.request_count);
      if (!Number.isSafeInteger(count) || count < 1) throw new Error("Rate-limit store returned an invalid counter.");
      const allowed = count <= maxRequests;
      return Object.freeze({
        allowed,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - count),
        retryAfterMs: allowed ? 0 : Math.max(1, windowStart + windowMs - now)
      });
    },
    async cleanup(now = clock()) {
      if (!Number.isSafeInteger(now) || now < 0) throw new TypeError("now is invalid.");
      const result = await pool.query(CLEANUP, [now]);
      return result.rowCount || 0;
    }
  });
}
