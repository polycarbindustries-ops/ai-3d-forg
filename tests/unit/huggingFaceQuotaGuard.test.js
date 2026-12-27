import test from "node:test";
import assert from "node:assert/strict";
import { getHuggingFaceQuotaStatus, reserveHuggingFaceFreeCall } from "../../server/ai/huggingFaceQuotaGuard.js";

test("HF calls stay locked when quota verification is absent", () => {
  const env = { HF_TOKEN: "configured-token" };
  assert.equal(getHuggingFaceQuotaStatus(env).enabled, false);
  assert.equal(getHuggingFaceQuotaStatus(env).freeQuotaVerified, false);
  assert.equal(getHuggingFaceQuotaStatus(env).mode, "locked-unverified-free-quota");
  assert.throws(() => reserveHuggingFaceFreeCall(env), error => error.status === 503);
});

test("environment flags and positive counts are claims, not independent quota proof", () => {
  const env = { HF_TOKEN: "x", HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "200" };
  const status = getHuggingFaceQuotaStatus(env);
  assert.equal(status.enabled, false);
  assert.equal(status.freeQuotaVerified, false);
  assert.equal(status.freeQuotaClaimed, true);
  assert.equal(status.declaredRemainingCalls, 200);
  assert.equal(status.remainingCalls, 0);
  assert.equal(status.mode, "locked-independent-verification-required");
  assert.throws(() => reserveHuggingFaceFreeCall(env), error =>
    error.code === "HF_FREE_QUOTA_LOCKED" && error.status === 503);
});

test("invalid quota counts never enable HF generation", () => {
  for (const remaining of ["0", "-1", "1.5", "not-a-number"]) {
    assert.equal(getHuggingFaceQuotaStatus({
      HF_TOKEN: "x",
      HF_FREE_QUOTA_VERIFIED: "true",
      HF_FREE_QUOTA_REMAINING: remaining
    }).enabled, false);
  }
});

test("missing HF token never attempts generation", () => {
  const env = { HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "5" };
  assert.throws(() => reserveHuggingFaceFreeCall(env), error => error.code === "HF_TOKEN_MISSING");
});
