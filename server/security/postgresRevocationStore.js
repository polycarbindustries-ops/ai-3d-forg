/**
 * PostgreSQL-backed revocation adapter.
 * Pass an already-configured pg-compatible Pool/Client; this module does not
 * create connections, read credentials, or choose a database provider.
 */
const UPSERT = `INSERT INTO titan_revoked_tokens (token_id, expires_at)
VALUES ($1, $2)
ON CONFLICT (token_id) DO UPDATE
SET expires_at = GREATEST(titan_revoked_tokens.expires_at, EXCLUDED.expires_at)`;
const LOOKUP = `SELECT 1 FROM titan_revoked_tokens
WHERE token_id = $1 AND expires_at > $2 LIMIT 1`;
const PURGE = `DELETE FROM titan_revoked_tokens WHERE expires_at <= $1`;

function validToken(tokenId, expiresAt) {
  if (typeof tokenId !== "string" || !tokenId.trim() || tokenId.length > 200) {
    throw new TypeError("A valid token ID is required.");
  }
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= 0) {
    throw new TypeError("A valid token expiry is required.");
  }
}

export function createPostgresRevocationStore({ pool, clock = () => Date.now() } = {}) {
  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("A PostgreSQL-compatible query pool is required.");
  }
  if (typeof clock !== "function") throw new TypeError("A clock function is required.");

  return Object.freeze({
    async revoke(tokenId, expiresAt) {
      validToken(tokenId, expiresAt);
      await pool.query(UPSERT, [tokenId, expiresAt]);
      return true;
    },
    async isRevoked(tokenId) {
      if (typeof tokenId !== "string" || !tokenId.trim() || tokenId.length > 200) {
        throw new TypeError("A valid token ID is required.");
      }
      const now = Math.floor(clock() / 1000);
      const result = await pool.query(LOOKUP, [tokenId, now]);
      return Array.isArray(result?.rows) && result.rows.length > 0;
    },
    async purge() {
      const now = Math.floor(clock() / 1000);
      const result = await pool.query(PURGE, [now]);
      return Number.isInteger(result?.rowCount) ? result.rowCount : 0;
    }
  });
}
