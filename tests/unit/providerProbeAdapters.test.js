import test from "node:test";
import assert from "node:assert/strict";
import { createProviderProbeAdapters } from "../../server/agent/providerProbeAdapters.js";

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

test("OpenAI probe performs only a fixed HTTPS GET and validates metadata", async () => {
  let request;
  const probes = createProviderProbeAdapters({
    env: { OPENAI_API_KEY: "test-openai-key" },
    fetchImpl: async (url, options) => { request = { url, options }; return jsonResponse({ data: [{ id: "model" }] }); }
  });
  assert.deepEqual(await probes.openai({ signal: new AbortController().signal }), { healthy: true });
  assert.equal(request.url, "https://api.openai.com/v1/models");
  assert.equal(request.options.method, "GET");
  assert.equal(request.options.redirect, "error");
  assert.equal(request.options.headers.Authorization, "Bearer test-openai-key");
  assert.equal(request.options.body, undefined);
});

test("Gemini probe uses fixed metadata endpoint and API-key header", async () => {
  let request;
  const probes = createProviderProbeAdapters({
    env: { GEMINI_API_KEY: "test-gemini-key" },
    fetchImpl: async (url, options) => { request = { url, options }; return jsonResponse({ models: [{ name: "models/example" }] }); }
  });
  assert.deepEqual(await probes.gemini({}), { healthy: true });
  assert.equal(request.url, "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1");
  assert.equal(request.options.headers["x-goog-api-key"], "test-gemini-key");
});

test("no adapter is created without a configured key and arbitrary URLs are not accepted", () => {
  assert.deepEqual(createProviderProbeAdapters({ env: {}, fetchImpl: async () => { throw new Error("must not run"); } }), {});
});

test("network failures are sanitized and do not reveal credentials", async () => {
  const secret = "private-test-secret";
  const probes = createProviderProbeAdapters({
    env: { OPENAI_API_KEY: secret },
    fetchImpl: async () => { throw new Error("request failed with " + secret); }
  });
  await assert.rejects(probes.openai({}), error => {
    assert.equal(error.message, "provider_probe_network_error");
    assert.equal(error.message.includes(secret), false);
    return true;
  });
});

test("HTTP failures and malformed payloads fail closed without parsing error bodies", async () => {
  const httpFailure = createProviderProbeAdapters({ env: { OPENAI_API_KEY: "key" }, fetchImpl: async () => jsonResponse({ error: "private" }, 429) });
  await assert.rejects(httpFailure.openai({}), /provider_probe_http_429/);
  const malformed = createProviderProbeAdapters({ env: { GEMINI_API_KEY: "key" }, fetchImpl: async () => jsonResponse({ unexpected: [] }) });
  await assert.rejects(malformed.gemini({}), /provider_probe_unexpected_payload/);
});

test("oversized provider metadata responses are rejected", async () => {
  const probes = createProviderProbeAdapters({
    env: { OPENAI_API_KEY: "key" },
    fetchImpl: async () => new Response(" ".repeat(70 * 1024), { headers: { "content-type": "application/json" } })
  });
  await assert.rejects(probes.openai({}), /provider_probe_response_too_large/);
});

test("aborted requests are not sent", async () => {
  let called = false;
  const probes = createProviderProbeAdapters({ env: { OPENAI_API_KEY: "key" }, fetchImpl: async () => { called = true; return jsonResponse({ data: [] }); } });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(probes.openai({ signal: controller.signal }), /provider_probe_aborted/);
  assert.equal(called, false);
});
