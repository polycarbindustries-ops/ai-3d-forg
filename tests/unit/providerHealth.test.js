import test from "node:test";
import assert from "node:assert/strict";
import { classifyProviderHealth, normalizeProviderHealth, fetchProviderHealth } from "../../www/js/providerHealth.js";

test("provider badge distinguishes eligible, locked and unconfigured providers", () => {
  assert.equal(classifyProviderHealth({ configured: true, enabled: true }), "ELIGIBLE");
  assert.equal(classifyProviderHealth({ configured: true, enabled: false }), "LOCKED");
  assert.equal(classifyProviderHealth({ configured: false, enabled: false }), "NOT CONFIGURED");
  assert.equal(classifyProviderHealth(null), "UNKNOWN");
});

test("provider health always reports groq, gemini and cloudflare without making generation calls", () => {
  const rows = normalizeProviderHealth({ providers: [
    { id: "groq", configured: true, enabled: true },
    { id: "gemini", configured: false, enabled: false },
    { id: "cloudflare", configured: true, enabled: false }
  ] });
  assert.deepEqual(rows.map(row => [row.id, row.status]), [
    ["groq", "ELIGIBLE"], ["gemini", "NOT CONFIGURED"], ["cloudflare", "LOCKED"]
  ]);
});

test("provider health uses only a read-only GET request and handles HTTP failure", async () => {
  let request;
  const result = await fetchProviderHealth({
    apiBase: "https://example.test/",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ providers: [
        { id: "groq", configured: true, enabled: true },
        { id: "gemini", configured: true, enabled: false },
        { id: "cloudflare", configured: false, enabled: false }
      ] }) };
    }
  });
  assert.equal(request.url, "https://example.test/api/providers");
  assert.equal(request.options.method, "GET");
  assert.deepEqual(result.map(item => item.status), ["ELIGIBLE", "LOCKED", "NOT CONFIGURED"]);
  await assert.rejects(fetchProviderHealth({ fetchImpl: async () => ({ ok: false, status: 503 }) }), /HTTP 503/);
});

test("provider refresh safely reports network and malformed JSON failures for retry", async () => {
  await assert.rejects(fetchProviderHealth({ fetchImpl: async () => { throw new Error("offline"); } }), /offline/);
  await assert.rejects(fetchProviderHealth({ fetchImpl: async () => ({ ok: true, json: async () => { throw new Error("invalid JSON"); } }) }), /invalid JSON/);
});
