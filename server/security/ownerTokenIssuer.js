import { createHmac, randomUUID } from "node:crypto";

const BASE64URL = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

export function issueOwnerToken(config, { now = Date.now(), ttlSeconds = 300, tokenId = randomUUID() } = {}) {
  if (!config || typeof config.signingSecret !== "string" ||
      Buffer.byteLength(config.signingSecret, "utf8") < 32 ||
      typeof config.ownerSubject !== "string" || !config.ownerSubject.trim() ||
      config.ownerSubject.trim() === "*" ||
      typeof config.issuer !== "string" || !config.issuer.trim() ||
      typeof config.audience !== "string" || !config.audience.trim() ||
      !Number.isInteger(config.maxTokenLifetimeSeconds) ||
      config.maxTokenLifetimeSeconds < 60 || config.maxTokenLifetimeSeconds > 900) {
    throw new TypeError("A validated owner authentication configuration is required.");
  }
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 60 ||
      ttlSeconds > config.maxTokenLifetimeSeconds || ttlSeconds > 900) {
    throw new RangeError("Owner token lifetime must be 60 seconds or more and no greater than the configured maximum (up to 900 seconds).");
  }
  if (!Number.isSafeInteger(now) || now <= 0) throw new TypeError("A valid current timestamp is required.");
  if (typeof tokenId !== "string" || !tokenId.trim() || tokenId.length > 200) {
    throw new TypeError("A valid token identifier is required.");
  }
  const issuedAt = Math.floor(now / 1000);
  const header = BASE64URL({ alg: "HS256", typ: "JWT" });
  const payload = BASE64URL({
    sub: config.ownerSubject.trim(), iss: config.issuer.trim(),
    aud: config.audience.trim(), iat: issuedAt, exp: issuedAt + ttlSeconds, jti: tokenId
  });
  const signingInput = `${header}.${payload}`;
  const signature = createHmac("sha256", config.signingSecret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}
