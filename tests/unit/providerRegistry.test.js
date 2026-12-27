import test from "node:test";
import assert from "node:assert/strict";
import { getProviderStatuses, normalizeProviderChat, generateProviderReply } from "../../server/ai/providerRegistry.js";

const configuredEnv = {
  GEMINI_API_KEY: "gem-secret",
  GROQ_API_KEY: "groq-secret",
  COHERE_API_KEY: "cohere-secret",
  CLOUDFLARE_API_TOKEN: "cf-secret",
  CLOUDFLARE_ACCOUNT_ID: "account-123",
  TITAN_AI_CALLS_ENABLED: "true"
};

test("provider statuses report configuration without enabling live calls or exposing credentials", () => {
  const statuses = getProviderStatuses(configuredEnv);
  assert.deepEqual(statuses.map(provider => provider.configured), [true, true, true, true]);
  assert.equal(statuses.every(provider => provider.enabled === false), true);
  assert.equal(statuses.every(provider => provider.advisory.decision === "advisory-only" && provider.advisory.applied === false), true);
  assert.equal(statuses.every(provider => provider.mode === "advisory-only-zero-spend"), true);
  assert.equal(JSON.stringify(statuses).includes("secret"), false);
  assert.equal(getProviderStatuses({}).every(provider => !provider.configured), true);
  assert.equal(getProviderStatuses({ CLOUDFLARE_API_TOKEN: "x" }).find(provider => provider.id === "cloudflare").configured, false);
});

test("chat validation rejects invalid roles, oversized history and missing user turn", () => {
  assert.equal(normalizeProviderChat({ messages: [{ role: "user", content: "Hi" }] }).ok, true);
  assert.equal(normalizeProviderChat({ messages: [{ role: "system", content: "x" }] }).ok, false);
  assert.equal(normalizeProviderChat({ messages: Array(21).fill({ role: "user", content: "x" }) }).ok, false);
  assert.equal(normalizeProviderChat({ messages: [{ role: "assistant", content: "x" }] }).ok, false);
});

test("live provider calls remain blocked even when deployment variables attempt to enable them", async () => {
  let fetchCalled = false;
  await assert.rejects(
    generateProviderReply({ provider: "gemini", messages: [{ role: "user", content: "Hi" }] }, configuredEnv, async () => {
      fetchCalled = true;
      throw new Error("fetch must not be called");
    }),
    error => error.code === "PROVIDER_CALLS_DISABLED" && error.status === 503
  );
  assert.equal(fetchCalled, false);
});

test("Cloudflare credentials alone never imply authenticated or quota-verified readiness", () => {
  const status = getProviderStatuses(configuredEnv).find(provider => provider.id === "cloudflare");
  assert.equal(status.configured, true);
  assert.equal(status.enabled, false);
  assert.equal(status.mode, "advisory-only-zero-spend");
});
