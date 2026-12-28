import test from "node:test";
import assert from "node:assert/strict";
import { getProviderStatuses, normalizeProviderChat, generateProviderReply } from "../../server/ai/providerRegistry.js";

const configuredEnv = {
  GEMINI_API_KEY: "gem-secret", GROQ_API_KEY: "groq-secret",
  COHERE_API_KEY: "cohere-secret", CLOUDFLARE_API_TOKEN: "cf-secret",
  CLOUDFLARE_ACCOUNT_ID: "account-123", TITAN_AI_CALLS_ENABLED: "true"
};
const message = { messages: [{ role: "user", content: "Hi" }] };

test("credentials alone never enable live provider calls", () => {
  const statuses = getProviderStatuses(configuredEnv);
  assert.deepEqual(statuses.map(provider => provider.configured), [true, true, true, true]);
  assert.equal(statuses.every(provider => provider.enabled === false), true);
  assert.equal(JSON.stringify(statuses).includes("secret"), false);
});

test("chat validation rejects invalid roles, oversized history and missing user turn", () => {
  assert.equal(normalizeProviderChat(message).ok, true);
  assert.equal(normalizeProviderChat({ messages: [{ role: "system", content: "x" }] }).ok, false);
  assert.equal(normalizeProviderChat({ messages: Array(21).fill({ role: "user", content: "x" }) }).ok, false);
  assert.equal(normalizeProviderChat({ messages: [{ role: "assistant", content: "x" }] }).ok, false);
});

test("live calls remain locked without explicit zero-spend owner attestation", async () => {
  let fetchCalled = false;
  await assert.rejects(generateProviderReply(message, configuredEnv, async () => { fetchCalled = true; }), error => error.code === "LIVE_PROVIDER_CALLS_LOCKED" && error.status === 503);
  assert.equal(fetchCalled, false);
});

test("only explicitly attested and allowlisted configured providers are enabled", () => {
  const env = { ...configuredEnv, TITAN_ZERO_SPEND_CONFIRMED: "true", TITAN_FREE_PROVIDER_ALLOWLIST: "groq" };
  const statuses = getProviderStatuses(env);
  assert.equal(statuses.find(item => item.id === "groq").enabled, true);
  assert.equal(statuses.find(item => item.id === "gemini").enabled, false);
  assert.equal(statuses.find(item => item.id === "cohere").enabled, false);
});

test("Groq successful response is returned through the allowlisted adapter", async () => {
  const env = { GROQ_API_KEY: "private-test-key", TITAN_ZERO_SPEND_CONFIRMED: "true", TITAN_FREE_PROVIDER_ALLOWLIST: "groq" };
  let calledUrl = "";
  const fakeFetch = async (url, options) => {
    calledUrl = url;
    assert.equal(options.headers.Authorization, "Bearer private-test-key");
    return { ok: true, json: async () => ({ choices: [{ message: { content: "Hello from Groq" } }] }) };
  };
  const output = await generateProviderReply(message, env, fakeFetch);
  assert.equal(output.text, "Hello from Groq");
  assert.equal(output.provider, "Groq");
  assert.equal(calledUrl, "https://api.groq.com/openai/v1/chat/completions");
});

test("provider quota exhaustion is reported clearly and does not fall back to paid services", async () => {
  const env = { GROQ_API_KEY: "test", TITAN_ZERO_SPEND_CONFIRMED: "true", TITAN_FREE_PROVIDER_ALLOWLIST: "groq" };
  await assert.rejects(generateProviderReply(message, env, async () => ({ ok: false, status: 429 })), error => error.code === "PROVIDER_FREE_QUOTA_EXHAUSTED" && /No paid fallback/.test(error.message));
});

test("quota exhaustion falls back only to the next allowlisted free provider", async () => {
  const env = {
    GROQ_API_KEY: "groq-test", GEMINI_API_KEY: "gemini-test",
    TITAN_ZERO_SPEND_CONFIRMED: "true",
    TITAN_FREE_PROVIDER_ALLOWLIST: "groq,gemini"
  };
  const urls = [];
  const fakeFetch = async (url) => {
    urls.push(url);
    if (url.includes("api.groq.com")) return { ok: false, status: 429 };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Gemini fallback answer" }] } }] }) };
  };
  const result = await generateProviderReply(message, env, fakeFetch);
  assert.equal(result.provider, "Google Gemini");
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.attempts[0].status, "quota-exhausted");
  assert.equal(urls.length, 2);
});
