import test from "node:test";
import assert from "node:assert/strict";
import { getProviderStatuses, normalizeProviderChat, generateProviderReply } from "../../server/ai/providerRegistry.js";

const allEnv = {
  GEMINI_API_KEY: "gem-secret",
  GROQ_API_KEY: "groq-secret",
  COHERE_API_KEY: "cohere-secret",
  CLOUDFLARE_API_TOKEN: "cf-secret",
  CLOUDFLARE_ACCOUNT_ID: "account-123",
  TITAN_AI_CALLS_ENABLED: "true",
  TITAN_FREE_TIER_ONLY: "true",
  TITAN_FREE_PROVIDERS: "gemini,groq,cohere,cloudflare"
};

test("provider status reports configured flags without exposing credentials", () => {
  const statuses = getProviderStatuses(allEnv);
  assert.deepEqual(statuses.map(p => p.configured), [true, true, true, true]);
  assert.equal(JSON.stringify(statuses).includes("secret"), false);
  assert.equal(getProviderStatuses({}).every(p => !p.configured), true);
  assert.equal(getProviderStatuses({ GEMINI_API_KEY: "x", TITAN_AI_CALLS_ENABLED: "true" })[0].freeTierAllowed, false);
  assert.equal(getProviderStatuses({ GEMINI_API_KEY: "x", TITAN_AI_CALLS_ENABLED: "true", TITAN_FREE_TIER_ONLY: "true", TITAN_FREE_PROVIDERS: "groq" })[0].enabled, false);
  assert.equal(getProviderStatuses({ CLOUDFLARE_API_TOKEN: "x" }).find(p => p.id === "cloudflare").configured, false);
});

test("chat validation rejects invalid roles, oversized history and missing user turn", () => {
  assert.equal(normalizeProviderChat({ messages: [{ role: "user", content: "Hi" }] }).ok, true);
  assert.equal(normalizeProviderChat({ messages: [{ role: "system", content: "x" }] }).ok, false);
  assert.equal(normalizeProviderChat({ messages: Array(21).fill({ role: "user", content: "x" }) }).ok, false);
  assert.equal(normalizeProviderChat({ messages: [{ role: "assistant", content: "x" }] }).ok, false);
});

test("Groq adapter calls the official OpenAI-compatible chat endpoint", async () => {
  let captured;
  const result = await generateProviderReply({ provider: "groq", messages: [{ role: "user", content: "Hi" }] }, allEnv,
    async (url, options) => {
      captured = { url, options };
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "Hello from Groq" } }] }) };
    });
  assert.equal(result.text, "Hello from Groq");
  assert.equal(captured.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(captured.options.headers.Authorization, "Bearer groq-secret");
});

test("Cohere adapter uses v2 chat and bearer auth", async () => {
  let captured;
  const result = await generateProviderReply({ provider: "cohere", messages: [{ role: "user", content: "Hi" }] }, allEnv,
    async (url, options) => {
      captured = { url, options };
      return { ok: true, status: 200, json: async () => ({ message: { content: [{ type: "text", text: "Hello from Cohere" }] } }) };
    });
  assert.equal(result.text, "Hello from Cohere");
  assert.equal(captured.url, "https://api.cohere.com/v2/chat");
  assert.equal(captured.options.headers.Authorization, "Bearer cohere-secret");
});

test("Cloudflare Workers AI adapter requires both credentials and builds account endpoint", async () => {
  let captured;
  const result = await generateProviderReply({ provider: "cloudflare", messages: [{ role: "user", content: "Hi" }] }, allEnv,
    async (url, options) => {
      captured = { url, options };
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "Hello from Cloudflare" } }] }) };
    });
  assert.equal(result.text, "Hello from Cloudflare");
  assert.equal(captured.url, "https://api.cloudflare.com/client/v4/accounts/account-123/ai/v1/chat/completions");
  assert.equal(captured.options.headers.Authorization, "Bearer cf-secret");
});

test("Gemini adapter calls Generative Language API with server-side key", async () => {
  let captured;
  const result = await generateProviderReply({ provider: "gemini", messages: [{ role: "user", content: "Hi" }] }, allEnv,
    async (url, options) => {
      captured = { url, options };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "Hello from Gemini" }] } }] }) };
    });
  assert.equal(result.text, "Hello from Gemini");
  assert.equal(captured.options.headers["x-goog-api-key"], "gem-secret");
});

test("auto mode falls back to next configured provider and reports fallback", async () => {
  let calls = 0;
  const result = await generateProviderReply({ provider: "auto", messages: [{ role: "user", content: "Hi" }] }, allEnv,
    async () => {
      calls++;
      if (calls === 1) return { ok: false, status: 503, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "Fallback worked" } }] }) };
    });
  assert.equal(result.provider, "groq");
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.failedProviders[0].provider, "gemini");
});

test("provider errors never return upstream body or credential details", async () => {
  await assert.rejects(
    generateProviderReply({ provider: "groq", messages: [{ role: "user", content: "Hi" }] }, allEnv,
      async () => ({ ok: false, status: 401, json: async () => ({ error: "groq-secret private response" }) })),
    error => error.code === "PROVIDER_AUTH_FAILED" && !error.message.includes("groq-secret")
  );
});

test("live provider calls are disabled unless the zero-spend switch is explicitly enabled", async () => {
  await assert.rejects(
    generateProviderReply({ provider: "groq", messages: [{ role: "user", content: "Hi" }] }, { GROQ_API_KEY: "secret" }, async () => {
      throw new Error("fetch must not be called");
    }),
    error => error.code === "PROVIDER_CALLS_DISABLED"
  );
});

test("auto mode does not fall through to another provider after quota or auth rejection", async () => {
  let calls = 0;
  await assert.rejects(generateProviderReply(
    { provider: "auto", messages: [{ role: "user", content: "Hi" }] },
    allEnv,
    async () => { calls++; return { ok: false, status: 429, json: async () => ({}) }; }
  ), error => error.code === "PROVIDER_RATE_LIMIT");
  assert.equal(calls, 1);
});
