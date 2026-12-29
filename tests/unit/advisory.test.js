import test from "node:test";
import assert from "node:assert/strict";
import { getAdvisories, normalizeExternalAdvisory, recordAdvisory } from "../../server/ai/advisory.js";

test("provider advisories report credential presence without exposing values or enabling calls", () => {
  const values = getAdvisories({
    GEMINI_API_KEY: "AIza-secret-secret-secret-secret",
    CLOUDFLARE_API_TOKEN: "cf-secret",
    CLOUDFLARE_ACCOUNT_ID: "account-1"
  });
  const gemini = values.find(item => item.id === "provider-gemini");
  const cloudflare = values.find(item => item.id === "provider-cloudflare");
  assert.equal(gemini.decision, "advisory-only");
  assert.equal(gemini.applied, false);
  assert.match(gemini.code, /CREDENTIAL_PRESENT/);
  assert.match(cloudflare.message, /not been independently verified/);
  assert.equal(JSON.stringify(values).includes("secret-secret"), false);
});

test("external suggestions are validated, sanitized, and never applied", () => {
  const result = normalizeExternalAdvisory({
    severity: "warning",
    code: "MODEL_REVIEW",
    title: "Model suggestion",
    message: "Provider suggests reviewing model settings.",
    suggestion: "Review manually before changing anything."
  }, "gemini");
  assert.equal(result.ok, true);
  assert.equal(result.advisory.source, "gemini");
  assert.equal(result.advisory.decision, "advisory-only");
  assert.equal(result.advisory.applied, false);
  assert.equal(normalizeExternalAdvisory({ message: "" }).ok, false);
});

test("advisory history is bounded and does not auto-apply suggestions", () => {
  const item = recordAdvisory({ message: "Review", suggestion: "Manual review only" });
  assert.equal(item.applied, false);
  assert.equal(item.decision, "advisory-only");
  assert.ok(getAdvisories({}, 1).length >= 1);
});

test("external advisory validation rejects malformed objects and overlong content", () => {
  for (const value of [null, undefined, "text", 42, []]) {
    assert.equal(normalizeExternalAdvisory(value).ok, false);
  }
  for (const input of [
    {},
    { message: "   " },
    { message: "valid message", suggestion: "x".repeat(501) },
    { message: "x".repeat(501) }
  ]) {
    assert.equal(normalizeExternalAdvisory(input).ok, false);
  }
});
