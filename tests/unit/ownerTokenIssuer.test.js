import test from "node:test";
import assert from "node:assert/strict";
import { issueOwnerToken } from "../../server/security/ownerTokenIssuer.js";
import { createJwtAuthenticator } from "../../server/security/jwtAuthenticator.js";
import { runOwnerTokenIssuer } from "../../scripts/issue-owner-token.js";

const config = {
  ownerSubject: "owner:verified-001",
  signingSecret: "test-only-secret-with-at-least-32-bytes",
  issuer: "titan-test-issuer", audience: "titan-test-api",
  maxTokenLifetimeSeconds: 900, clockSkewSeconds: 30
};
const decode = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));

test("issuer creates short-lived owner JWT accepted by Task 06 verifier", async () => {
  const now = 1_800_000_000_000;
  const token = issueOwnerToken(config, { now, ttlSeconds: 300, tokenId: "test-jti-1" });
  const claims = decode(token);
  assert.equal(claims.sub, config.ownerSubject);
  assert.equal(claims.iss, config.issuer);
  assert.equal(claims.aud, config.audience);
  assert.equal(claims.exp - claims.iat, 300);
  assert.equal(claims.jti, "test-jti-1");
  const authenticate = createJwtAuthenticator(config, { clock: () => now + 1000 });
  assert.deepEqual(await authenticate({ headers: { authorization: `Bearer ${token}` } }), {
    authenticated: true, subject: config.ownerSubject
  });
});

test("issuer rejects missing config, weak secret, wildcard owner and invalid TTL", () => {
  assert.throws(() => issueOwnerToken(null), /validated owner/);
  assert.throws(() => issueOwnerToken({ ...config, signingSecret: "weak" }), /validated owner/);
  assert.throws(() => issueOwnerToken({ ...config, ownerSubject: "*" }), /validated owner/);
  assert.throws(() => issueOwnerToken(config, { ttlSeconds: 30 }), /lifetime/);
  assert.throws(() => issueOwnerToken(config, { ttlSeconds: 901 }), /lifetime/);
  assert.throws(() => issueOwnerToken({ ...config, maxTokenLifetimeSeconds: 60 }, { ttlSeconds: 61 }), /lifetime/);
});

test("issued token expires and is rejected by verifier after expiry", async () => {
  const now = 1_800_000_000_000;
  const token = issueOwnerToken(config, { now, ttlSeconds: 60 });
  const authenticate = createJwtAuthenticator(config, { clock: () => now + 100_000 });
  assert.equal(await authenticate({ headers: { authorization: `Bearer ${token}` } }), null);
});

test("CLI refuses captured output and emits no token", () => {
  let output = "", errors = "";
  const result = runOwnerTokenIssuer({
    env: {}, stdout: { isTTY: false, write: (v) => { output += v; } },
    stderr: { write: (v) => { errors += v; } }
  });
  assert.equal(result, 2);
  assert.equal(output, "");
  assert.match(errors, /interactive terminal/);
});

test("CLI emits token only to an interactive terminal", () => {
  let output = "", errors = "";
  const result = runOwnerTokenIssuer({
    env: {
      TITAN_OWNER_SUBJECT: config.ownerSubject,
      TITAN_AUTH_HS256_SECRET: config.signingSecret,
      TITAN_AUTH_ISSUER: config.issuer,
      TITAN_AUTH_AUDIENCE: config.audience,
      TITAN_OWNER_TOKEN_TTL_SECONDS: "300"
    },
    stdout: { isTTY: true, write: (v) => { output += v; } },
    stderr: { write: (v) => { errors += v; } },
    now: 1_800_000_000_000
  });
  assert.equal(result, 0);
  assert.equal(output.trim().split(".").length, 3);
  assert.doesNotMatch(errors, /eyJ/);
  assert.match(errors, /expires automatically/);
});
