import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { loadAuthConfig } from "../../server/security/authConfig.js";
import { createJwtAuthenticator } from "../../server/security/jwtAuthenticator.js";
import { createRuntimeAuth } from "../../server/security/runtimeAuth.js";
import { createControlPlane } from "../../server/security/controlPlane.js";

const SECRET = "test-only-secret-with-at-least-32-bytes";
const ENV = {
  TITAN_OWNER_SUBJECT: "owner-123",
  TITAN_AUTH_HS256_SECRET: SECRET,
  TITAN_AUTH_ISSUER: "https://auth.example.test",
  TITAN_AUTH_AUDIENCE: "titan-brain-api",
  TITAN_AUTH_MAX_LIFETIME_SECONDS: "900"
};

function b64(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function signToken(claims, header = { alg: "HS256", typ: "JWT" }, secret = SECRET) {
  const encodedHeader = b64(header);
  const encodedClaims = b64(claims);
  const input = `${encodedHeader}.${encodedClaims}`;
  const signature = createHmac("sha256", secret).update(input).digest("base64url");
  return `${input}.${signature}`;
}

function validClaims(now = 1_800_000_000) {
  return {
    sub: "owner-123",
    iss: ENV.TITAN_AUTH_ISSUER,
    aud: ENV.TITAN_AUTH_AUDIENCE,
    iat: now,
    exp: now + 300
  };
}

function context(token) {
  return { headers: { authorization: `Bearer ${token}` } };
}

test("authentication configuration fails closed when required values are missing", () => {
  assert.throws(() => loadAuthConfig({}), /missing required server configuration/);
});

test("authentication configuration rejects short secrets and wildcard owner", () => {
  assert.throws(() => loadAuthConfig({ ...ENV, TITAN_AUTH_HS256_SECRET: "short" }), /at least 32 bytes/);
  assert.throws(() => loadAuthConfig({ ...ENV, TITAN_OWNER_SUBJECT: "*" }), /exact subject/);
});

test("authentication configuration caps token lifetime at 15 minutes", () => {
  assert.throws(() => loadAuthConfig({ ...ENV, TITAN_AUTH_MAX_LIFETIME_SECONDS: "901" }), /60 to 900/);
  assert.equal(loadAuthConfig(ENV).maxTokenLifetimeSeconds, 900);
});

test("verifies a correctly signed owner token and returns minimal identity", async () => {
  const config = loadAuthConfig(ENV);
  const authenticate = createJwtAuthenticator(config, { clock: () => 1_800_000_000_000 });
  const principal = await authenticate(context(signToken(validClaims())));
  assert.deepEqual(principal, { authenticated: true, subject: "owner-123" });
  assert.equal(Object.hasOwn(principal, "role"), false);
});

test("rejects missing, malformed, oversized and tampered bearer tokens", async () => {
  const authenticate = createJwtAuthenticator(loadAuthConfig(ENV), { clock: () => 1_800_000_000_000 });
  assert.equal(await authenticate({ headers: {} }), null);
  assert.equal(await authenticate(context("not.a.valid.token")), null);
  assert.equal(await authenticate({ headers: { authorization: `Bearer ${"a".repeat(9000)}` } }), null);
  const token = signToken(validClaims());
  assert.equal(await authenticate(context(token.slice(0, -1) + (token.endsWith("a") ? "b" : "a"))), null);
});

test("rejects algorithm confusion and unsigned tokens", async () => {
  const authenticate = createJwtAuthenticator(loadAuthConfig(ENV), { clock: () => 1_800_000_000_000 });
  assert.equal(await authenticate(context(signToken(validClaims(), { alg: "none", typ: "JWT" }))), null);
  assert.equal(await authenticate(context(signToken(validClaims(), { alg: "HS512", typ: "JWT" }))), null);
});

test("rejects invalid issuer, audience, expiry, not-before and excessive lifetime", async () => {
  const authenticate = createJwtAuthenticator(loadAuthConfig(ENV), { clock: () => 1_800_000_000_000 });
  const cases = [
    { ...validClaims(), iss: "wrong" },
    { ...validClaims(), aud: "wrong" },
    { ...validClaims(), exp: 1_799_999_900 },
    { ...validClaims(), nbf: 1_800_000_100 },
    { ...validClaims(), exp: 1_800_001_000 }
  ];
  for (const claims of cases) {
    assert.equal(await authenticate(context(signToken(claims))), null);
  }
});

test("runtime factory provides server owner identity and trusted adapter", async () => {
  const runtime = createRuntimeAuth(ENV, { clock: () => 1_800_000_000_000 });
  assert.equal(runtime.ownerSubject, "owner-123");
  assert.deepEqual(await runtime.authenticate(context(signToken(validClaims()))), {
    authenticated: true,
    subject: "owner-123"
  });
  assert.equal(Object.hasOwn(runtime, "signingSecret"), false);
});

test("verified token identity is compatible with Task 05 owner control plane", async () => {
  const runtime = createRuntimeAuth(ENV, { clock: () => 1_800_000_000_000 });
  const control = createControlPlane(runtime);
  const token = signToken(validClaims());
  const grant = await control.grantPermission(context(token), {
    action: "settings.update",
    resource: "owner-settings",
    operation: "write"
  }, 60_000);
  assert.equal(grant.allowed, true);
});
