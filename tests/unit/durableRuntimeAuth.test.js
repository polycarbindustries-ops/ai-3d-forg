import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { createRuntimeAuth } from "../../server/security/runtimeAuth.js";
import { createRouteSecurity } from "../../server/security/routeSecurity.js";
import { loadAsymmetricIssuerConfig } from "../../server/security/asymmetricAuthConfig.js";
import { issueRs256OwnerToken } from "../../server/security/rs256OwnerTokenIssuer.js";

const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const privatePem = pair.privateKey.export({ type: "pkcs8", format: "pem" });
const publicPem = pair.publicKey.export({ type: "spki", format: "pem" });
const now = 1_800_000_000_000;
const env = {
  TITAN_AUTH_MODE: "RS256",
  TITAN_OWNER_SUBJECT: "owner:durable-test",
  TITAN_AUTH_ISSUER: "titan-issuer",
  TITAN_AUTH_AUDIENCE: "titan-api",
  TITAN_AUTH_KEY_ID: "test-key",
  TITAN_AUTH_PRIVATE_KEY_PEM: privatePem,
  TITAN_AUTH_PUBLIC_KEY_PEM: publicPem,
  TITAN_AUTH_MAX_LIFETIME_SECONDS: "900",
  TITAN_REQUIRE_DURABLE_REVOCATION: "true"
};
const token = () => issueRs256OwnerToken({
  ...loadAsymmetricIssuerConfig(env),
  privateKey: pair.privateKey
}, { now, ttlSeconds: 300, tokenId: "durable-session-1" });
const req = value => ({ headers: { authorization: `Bearer ${value}` } });

test("runtime fails closed when durable revocation is required but no store is injected", () => {
  assert.throws(() => createRuntimeAuth(env, { clock: () => now + 1000 }), /no store was injected/);
});

test("route security revokes the authenticated current session through injected durable store", async () => {
  const revoked = [];
  const store = {
    async revoke(id, expiry) { revoked.push({ id, expiry }); },
    async isRevoked(id) { return revoked.some(item => item.id === id); }
  };
  const security = createRouteSecurity({ env, clock: () => now + 1000, revocationStore: store });
  const bearer = token();
  const response = await security.revokeCurrentSession(req(bearer));
  assert.deepEqual(response, { allowed: true, statusCode: 200 });
  assert.equal(revoked.length, 1);
  assert.equal(revoked[0].id, "durable-session-1");
  assert.equal(await security.requireOwner(req(bearer)).then(x => x.allowed), false);
});

test("revocation store failure returns unavailable and authentication fails closed", async () => {
  const store = {
    async revoke() { throw new Error("database offline"); },
    async isRevoked() { return false; }
  };
  const security = createRouteSecurity({ env, clock: () => now + 1000, revocationStore: store });
  assert.deepEqual(await security.revokeCurrentSession(req(token())), {
    allowed: false, statusCode: 503, reason: "revocation-store-unavailable"
  });
  const lookupFailure = createRouteSecurity({
    env,
    clock: () => now + 1000,
    revocationStore: { async revoke() {}, async isRevoked() { throw new Error("database offline"); } }
  });
  // Authentication maps lookup failures to a generic 401 without exposing DB diagnostics.
  assert.deepEqual(await lookupFailure.requireOwner(req(token())), {
    allowed: false, statusCode: 401, reason: "authentication-required"
  });
});

test("durable revocation is rejected in HS256 compatibility mode", () => {
  assert.throws(() => createRuntimeAuth({
    ...env, TITAN_AUTH_MODE: "HS256"
  }), /requires RS256/);
});
