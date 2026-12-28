import test from "node:test";
import assert from "node:assert/strict";
import { inspectEnvironment, validateStartupEnvironment } from "../../server/config/environment.js";

test("Cloudflare configuration requires both token and account ID", () => {
  assert.equal(inspectEnvironment({ CLOUDFLARE_API_TOKEN: "token" }).providers.cloudflare.configured, false);
  assert.equal(inspectEnvironment({ CLOUDFLARE_ACCOUNT_ID: "account" }).providers.cloudflare.configured, false);
  assert.equal(inspectEnvironment({
    CLOUDFLARE_API_TOKEN: "token",
    CLOUDFLARE_ACCOUNT_ID: "account"
  }).providers.cloudflare.configured, true);
});

test("startup validation reports incomplete Cloudflare configuration without exposing secrets", () => {
  const result = validateStartupEnvironment({ CLOUDFLARE_API_TOKEN: "top-secret" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(error => error.includes("CLOUDFLARE_ACCOUNT_ID")));
  assert.equal(JSON.stringify(result).includes("top-secret"), false);
});

test("missing optional providers do not block startup", () => {
  const result = validateStartupEnvironment({ PORT: "3000" });
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics.providers.gemini.configured, false);
});

test("invalid and whitespace ports are reported clearly", () => {
  assert.equal(validateStartupEnvironment({ PORT: "99999" }).ok, false);
  assert.equal(validateStartupEnvironment({ PORT: "   " }).ok, false);
});

test("free-only policy cannot be overridden by environment variables", () => {
  const result = inspectEnvironment({ TITAN_AI_CALLS_ENABLED: "true", HF_TOKEN: "present" });
  assert.equal(result.costPolicy.freeTierOnly, true);
  assert.equal(result.costPolicy.paidCallsAllowed, false);
  assert.equal(result.costPolicy.liveCallsEnabled, false);
  assert.equal(result.costPolicy.liveCallOverrideAccepted, false);
  assert.equal(result.features.huggingFace3D.configured, true);
  assert.equal(result.features.huggingFace3D.enabled, false);
  assert.equal(result.features.huggingFace3D.freeQuotaVerified, false);
  assert.equal(result.features.huggingFace3D.freeQuotaClaimed, false);
  assert.equal(result.providers.cloudflare.enabled, false);
});

test("HF environment quota claims are not reported as independently verified", () => {
  const result = inspectEnvironment({
    HF_TOKEN: "token",
    HF_FREE_QUOTA_VERIFIED: "true",
    HF_FREE_QUOTA_REMAINING: "99"
  });
  assert.equal(result.features.huggingFace3D.freeQuotaVerified, false);
  assert.equal(result.features.huggingFace3D.freeQuotaClaimed, true);
  assert.equal(result.features.huggingFace3D.enabled, false);
});


test("owner access diagnostics expose only presence and coarse length buckets", () => {
  const missing = inspectEnvironment({});
  assert.equal(missing.ownerAccess.accessCodePresent, false);
  assert.equal(missing.ownerAccess.accessCodeLengthBucket, "0");

  const whitespace = inspectEnvironment({ TITAN_ACCESS_CODE: "   \\t  " });
  assert.equal(whitespace.ownerAccess.accessCodePresent, false);
  assert.equal(whitespace.ownerAccess.accessCodeLengthBucket, "0");

  const short = inspectEnvironment({ TITAN_ACCESS_CODE: "123456789012345" });
  assert.equal(short.ownerAccess.accessCodePresent, true);
  assert.equal(short.ownerAccess.accessCodeLengthBucket, "1-15");
  assert.equal(short.ownerAccess.configured, false);

  const valid = inspectEnvironment({ TITAN_ACCESS_CODE: "0123456789abcdef" });
  assert.equal(valid.ownerAccess.accessCodePresent, true);
  assert.equal(valid.ownerAccess.accessCodeLengthBucket, "16+");
  assert.equal(valid.ownerAccess.configured, true);

  for (const result of [missing, whitespace, short, valid]) {
    assert.equal(JSON.stringify(result).includes("0123456789abcdef"), false);
    assert.equal(JSON.stringify(result).includes("123456789012345"), false);
  }
});

test("owner access diagnostics report only configuration state, never the secret", () => {
  const missing = inspectEnvironment({ TITAN_ACCESS_CODE: "short" });
  assert.equal(missing.ownerAccess.configured, false);
  assert.equal(missing.ownerAccess.minimumLength, 16);
  assert.equal(JSON.stringify(missing).includes("short"), false);

  const configured = inspectEnvironment({ TITAN_ACCESS_CODE: "a-valid-long-owner-code" });
  assert.equal(configured.ownerAccess.configured, true);
  assert.equal(JSON.stringify(configured).includes("a-valid-long-owner-code"), false);
});
