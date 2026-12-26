import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_TOKEN_CHARS = 8192;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function decodeSegment(segment) {
  if (
    typeof segment !== "string" ||
    !segment.length ||
    !BASE64URL_PATTERN.test(segment)
  ) {
    throw new Error("Invalid token encoding.");
  }
  return Buffer.from(segment, "base64url");
}

function parseJsonSegment(segment) {
  const parsed = JSON.parse(decodeSegment(segment).toString("utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid token claims.");
  }
  return parsed;
}

function getBearerToken(context) {
  const headers = context?.headers;
  const value = headers?.authorization;

  if (typeof value !== "string" || value.length > MAX_TOKEN_CHARS + 7) {
    return null;
  }

  const match = value.match(/^Bearer ([A-Za-z0-9_.-]+)$/);
  if (!match || match[1].length > MAX_TOKEN_CHARS) return null;
  return match[1];
}

export function createJwtAuthenticator(config, { clock = () => Date.now() } = {}) {
  if (
    !config ||
    typeof config.signingSecret !== "string" ||
    Buffer.byteLength(config.signingSecret, "utf8") < 32 ||
    typeof config.issuer !== "string" ||
    typeof config.audience !== "string" ||
    !Number.isInteger(config.maxTokenLifetimeSeconds) ||
    config.maxTokenLifetimeSeconds < 60 ||
    config.maxTokenLifetimeSeconds > 900
  ) {
    throw new TypeError("A validated authentication configuration is required.");
  }

  return async function authenticate(context) {
    try {
      const token = getBearerToken(context);
      if (!token) return null;

      const parts = token.split(".");
      if (parts.length !== 3 || parts.some((part) => !part)) return null;

      const header = parseJsonSegment(parts[0]);
      const claims = parseJsonSegment(parts[1]);

      // Explicit algorithm allow-list: never accept none, HS384, or HS512.
      if (header.alg !== "HS256" || header.typ !== "JWT") return null;

      const suppliedSignature = decodeSegment(parts[2]);
      const expectedSignature = createHmac("sha256", config.signingSecret)
        .update(`${parts[0]}.${parts[1]}`)
        .digest();

      if (
        suppliedSignature.length !== expectedSignature.length ||
        !timingSafeEqual(suppliedSignature, expectedSignature)
      ) return null;

      const now = Math.floor(clock() / 1000);
      const skew = Number.isInteger(config.clockSkewSeconds)
        ? Math.min(Math.max(config.clockSkewSeconds, 0), 60)
        : 30;

      if (
        typeof claims.sub !== "string" ||
        !claims.sub.trim() ||
        claims.sub.length > 200 ||
        claims.iss !== config.issuer ||
        !(
          claims.aud === config.audience ||
          (Array.isArray(claims.aud) && claims.aud.includes(config.audience))
        ) ||
        !Number.isInteger(claims.iat) ||
        !Number.isInteger(claims.exp) ||
        claims.exp <= claims.iat ||
        claims.exp - claims.iat > config.maxTokenLifetimeSeconds ||
        claims.iat > now + skew ||
        claims.exp <= now - skew ||
        (claims.nbf !== undefined &&
          (!Number.isInteger(claims.nbf) || claims.nbf > now + skew))
      ) return null;

      // Only return the minimum trusted identity; do not propagate arbitrary
      // token claims or roles into the application permission system.
      return Object.freeze({
        authenticated: true,
        subject: claims.sub
      });
    } catch {
      // Authentication failures are intentionally indistinguishable.
      return null;
    }
  };
}
