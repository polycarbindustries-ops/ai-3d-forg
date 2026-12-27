import test from "node:test";
import assert from "node:assert/strict";
import { getCouncilProviderStatus, runAiCouncil } from "../../server/ai/multiAiCouncil.js";

test("council provider status exposes readiness but never API keys", () => {
  const status = getCouncilProviderStatus({
    OPENAI_API_KEY: "open-secret",
    ANTHROPIC_API_KEY: "claude-secret",
    GEMINI_API_KEY: "gemini-secret"
  });
  assert.equal(status.filter(x => x.configured).length, 3);
  assert.equal(JSON.stringify(status).includes("secret"), false);
});

test("council refuses to run until at least two providers are configured", async () => {
  await assert.rejects(
    runAiCouncil({ prompt: "Plan a safe test" }, { GEMINI_API_KEY: "only-one" }),
    error => error.code === "COUNCIL_NEEDS_TWO_PROVIDERS"
  );
});

test("council validates task length", async () => {
  await assert.rejects(
    runAiCouncil({ prompt: " " }, { GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" }),
    error => error.code === "INVALID_COUNCIL_REQUEST"
  );
});

test("three providers contribute independently and chair synthesizes shared responses", async () => {
  const env = {
    OPENAI_API_KEY: "open-secret",
    ANTHROPIC_API_KEY: "claude-secret",
    GEMINI_API_KEY: "gemini-secret"
  };
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url, options });
    if (url.includes("anthropic.com")) return {
      ok: true, status: 200,
      json: async () => ({ content: [{ type: "text", text: "Claude analysis" }] })
    };
    if (url.includes("openai.com")) return {
      ok: true, status: 200,
      json: async () => ({ choices: [{ message: { content: "ChatGPT analysis" } }] })
    };
    return {
      ok: true, status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "Gemini analysis and synthesis" }] } }] })
    };
  };
  const result = await runAiCouncil({ prompt: "Design a test workflow" }, env, fakeFetch);
  assert.equal(result.success, true);
  assert.equal(result.contributions.filter(x => x.status === "success").length, 3);
  assert.equal(result.synthesis.provider, "gemini");
  assert.equal(calls.length, 4);
  const synthesisRequest = JSON.parse(calls.filter(x => x.url.includes("generativelanguage.googleapis.com")).at(-1).options.body);
  assert.ok(synthesisRequest.contents[0].parts[0].text.includes("Claude analysis"));
  assert.ok(synthesisRequest.contents[0].parts[0].text.includes("ChatGPT analysis"));
  assert.ok(synthesisRequest.contents[0].parts[0].text.includes("Gemini analysis"));
});

test("council does not claim consensus when fewer than two models respond", async () => {
  const env = { GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" };
  await assert.rejects(
    runAiCouncil({ prompt: "Review this plan" }, env, async () => ({
      ok: false, status: 503, json: async () => ({})
    })),
    error => error.code === "COUNCIL_INSUFFICIENT_RESPONSES"
  );
});
