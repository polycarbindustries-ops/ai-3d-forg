import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const SECRET = "route-security-integration-test-secret-32-bytes";
process.env.NODE_ENV = "test";
process.env.TITAN_OWNER_SUBJECT = "owner-integration";
process.env.TITAN_AUTH_HS256_SECRET = SECRET;
process.env.TITAN_AUTH_ISSUER = "https://integration.example.test";
process.env.TITAN_AUTH_AUDIENCE = "titan-brain-api";
process.env.TITAN_AUTH_MAX_LIFETIME_SECONDS = "900";
delete process.env.HF_TOKEN;

function makeToken(subject = "owner-integration") {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const h = encode({ alg: "HS256", typ: "JWT" });
  const p = encode({
    sub: subject,
    iss: process.env.TITAN_AUTH_ISSUER,
    aud: process.env.TITAN_AUTH_AUDIENCE,
    iat: now,
    exp: now + 300
  });
  const input = `${h}.${p}`;
  return `${input}.${createHmac("sha256", SECRET).update(input).digest("base64url")}`;
}

test("HTTP routes enforce owner authentication, scoped permissions and Emergency Stop", async (t) => {
  const { server } = await import("../../server/server.js");
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  const ownerHeaders = {
    authorization: `Bearer ${makeToken()}`,
    "content-type": "application/json"
  };
  const guestHeaders = {
    authorization: `Bearer ${makeToken("guest")}`,
    "content-type": "application/json"
  };
  const post = (path, headers, body = {}) => fetch(base + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });

  const health = await fetch(base + "/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { success: true, status: "ok" });
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("x-frame-options"), "DENY");
  assert.equal(health.headers.get("content-security-policy"), "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");

  const noAuth = await post("/api/agent/plan", { "content-type": "application/json" }, { inputType: "image" });
  assert.equal(noAuth.status, 401);

  const guest = await post("/api/agent/plan", guestHeaders, { inputType: "image" });
  assert.equal(guest.status, 403);

  const noGrant = await post("/api/agent/plan", ownerHeaders, { inputType: "image" });
  assert.equal(noGrant.status, 403);

  const grantResponse = await post("/api/admin/permissions", ownerHeaders, { route: "agentPlan", ttlMs: 60_000 });
  assert.equal(grantResponse.status, 201);

  const allowedPlan = await post("/api/agent/plan", ownerHeaders, { inputType: "image", prompt: "test" });
  assert.notEqual(allowedPlan.status, 401);
  assert.notEqual(allowedPlan.status, 403);

  const guestAdmin = await fetch(base + "/api/admin/security/status", { headers: guestHeaders });
  assert.equal(guestAdmin.status, 403);

  const stop = await post("/api/admin/emergency-stop", ownerHeaders, { reason: "integration test" });
  assert.equal(stop.status, 200);
  const blocked = await post("/api/agent/plan", ownerHeaders, { inputType: "image" });
  assert.equal(blocked.status, 423);

  const resetWithoutAck = await post("/api/admin/emergency-stop/reset", ownerHeaders, { acknowledged: false });
  assert.equal(resetWithoutAck.status, 409);
  const reset = await post("/api/admin/emergency-stop/reset", ownerHeaders, { acknowledged: true });
  assert.equal(reset.status, 200);

  const generateNoGrant = await post("/api/image-to-3d", ownerHeaders, {});
  assert.equal(generateNoGrant.status, 403);

  const generateGrant = await post("/api/admin/permissions", ownerHeaders, { route: "modelGenerate", ttlMs: 60_000 });
  assert.equal(generateGrant.status, 201);
  const generateGrantBody = await generateGrant.json();
  const generateNoProvider = await post("/api/image-to-3d", ownerHeaders, {});
  assert.equal(generateNoProvider.status, 500);
  assert.equal((await generateNoProvider.json()).error, "3D generation is temporarily unavailable.");

  const revoked = await fetch(base + `/api/admin/permissions/${generateGrantBody.grant.id}`, {
    method: "DELETE",
    headers: ownerHeaders
  });
  assert.equal(revoked.status, 200);
  const deniedAfterRevoke = await post("/api/image-to-3d", ownerHeaders, {});
  assert.equal(deniedAfterRevoke.status, 403);

  const modelNoAuth = await fetch(base + "/api/models/00000000-0000-0000-0000-000000000000");
  assert.equal(modelNoAuth.status, 401);

  const cors = await fetch(base + "/api/health", {
    method: "OPTIONS",
    headers: { origin: "https://polycarbindustries-ops.github.io" }
  });
  assert.match(cors.headers.get("access-control-allow-headers"), /Authorization/i);
});
