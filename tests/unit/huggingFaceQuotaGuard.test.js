import test from "node:test";
import assert from "node:assert/strict";
import { getHuggingFaceQuotaStatus, reserveHuggingFaceFreeCall } from "../../server/ai/huggingFaceQuotaGuard.js";

test("HF calls stay locked when quota verification is absent", () => {
  const env = { HF_TOKEN: "configured-token" };
  assert.equal(getHuggingFaceQuotaStatus(env).enabled, false);
  assert.equal(getHuggingFaceQuotaStatus(env).mode, "locked-unverified-free-quota");
  assert.throws(() => reserveHuggingFaceFreeCall(env), error => error.status === 503);
});

test("HF free quota requires a verified flag and a positive integer count", () => {
  assert.equal(getHuggingFaceQuotaStatus({ HF_TOKEN: "x", HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "0" }).enabled, false);
  assert.equal(getHuggingFaceQuotaStatus({ HF_TOKEN: "x", HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "-1" }).enabled, false);
  assert.equal(getHuggingFaceQuotaStatus({ HF_TOKEN: "x", HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "2" }).enabled, true);
});

test("each HF call reserves one free call and cannot exceed the configured count", () => {
  const env = { HF_TOKEN: "x", HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "2" };
  assert.equal(reserveHuggingFaceFreeCall(env).remainingCalls, 1);
  assert.equal(reserveHuggingFaceFreeCall(env).remainingCalls, 0);
  assert.throws(() => reserveHuggingFaceFreeCall(env), error => error.code === "HF_FREE_QUOTA_LOCKED" && error.status === 503);
  assert.equal(getHuggingFaceQuotaStatus(env).mode, "free-quota-exhausted");
});

test("missing HF token never attempts generation", () => {
  const env = { HF_FREE_QUOTA_VERIFIED: "true", HF_FREE_QUOTA_REMAINING: "5" };
  assert.throws(() => reserveHuggingFaceFreeCall(env), error => error.code === "HF_TOKEN_MISSING");
});
