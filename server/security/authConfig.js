/**
 * Loads server-only authentication configuration.
 * Secrets are never returned in status objects or error messages.
 */
export function loadAuthConfig(env = process.env) {
  const ownerSubject = env.TITAN_OWNER_SUBJECT;
  const signingSecret = env.TITAN_AUTH_HS256_SECRET;
  const issuer = env.TITAN_AUTH_ISSUER;
  const audience = env.TITAN_AUTH_AUDIENCE;

  const required = [
    ["TITAN_OWNER_SUBJECT", ownerSubject],
    ["TITAN_AUTH_HS256_SECRET", signingSecret],
    ["TITAN_AUTH_ISSUER", issuer],
    ["TITAN_AUTH_AUDIENCE", audience]
  ];

  const missing = required
    .filter(([, value]) => typeof value !== "string" || !value.trim())
    .map(([name]) => name);

  if (missing.length) {
    throw new Error(`Authentication is disabled: missing required server configuration: ${missing.join(", ")}.`);
  }

  if (ownerSubject.trim() === "*" || ownerSubject.trim().length > 200) {
    throw new Error("TITAN_OWNER_SUBJECT must be an exact subject identifier.");
  }

  if (Buffer.byteLength(signingSecret, "utf8") < 32) {
    throw new Error("TITAN_AUTH_HS256_SECRET must contain at least 32 bytes.");
  }

  if ([issuer, audience].some((value) => value.trim().length > 500)) {
    throw new Error("Authentication issuer and audience values are too long.");
  }

  const maxTokenLifetimeSeconds = Number(
    env.TITAN_AUTH_MAX_LIFETIME_SECONDS || 900
  );

  if (
    !Number.isInteger(maxTokenLifetimeSeconds) ||
    maxTokenLifetimeSeconds < 60 ||
    maxTokenLifetimeSeconds > 900
  ) {
    throw new Error("TITAN_AUTH_MAX_LIFETIME_SECONDS must be an integer from 60 to 900.");
  }

  return Object.freeze({
    ownerSubject: ownerSubject.trim(),
    signingSecret,
    issuer: issuer.trim(),
    audience: audience.trim(),
    maxTokenLifetimeSeconds,
    clockSkewSeconds: 30
  });
}
