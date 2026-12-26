import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../../www/js/apiClient.js";

function response(status = 200, body = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    blob: async () => new Blob(["glb"])
  };
}

test("session token stays in memory and is attached as a bearer header", async () => {
  let captured;
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    fetchImpl: async (url, options) => { captured = { url, options }; return response(); }
  });
  assert.equal(client.hasSession(), false);
  client.setToken("header.payload.signature");
  assert.equal(client.hasSession(), true);
  await client.request("/api/admin/security/status");
  assert.equal(captured.options.headers.get("Authorization"), "Bearer header.payload.signature");
  assert.equal(captured.url, "https://api.example.test/api/admin/security/status");
  client.clearToken();
  assert.equal(client.hasSession(), false);
});

test("invalid token shapes and unsafe API paths are rejected", async () => {
  const client = createApiClient({ fetchImpl: async () => response() });
  assert.throws(() => client.setToken("not-a-jwt"), /three-part/);
  await assert.rejects(client.request("//evil.example/path"), /same-origin/);
  await assert.rejects(client.request("https://evil.example/path"), /same-origin/);
});

test("401 response clears the in-memory session", async () => {
  const client = createApiClient({ fetchImpl: async () => response(401) });
  client.setToken("a.b.c");
  await assert.rejects(client.request("/api/admin/security/status"), /Session expired/);
  assert.equal(client.hasSession(), false);
});

test("423 response reports Emergency Stop without clearing session", async () => {
  const client = createApiClient({ fetchImpl: async () => response(423) });
  client.setToken("a.b.c");
  await assert.rejects(client.request("/api/agent/plan"), /Emergency Stop/);
  assert.equal(client.hasSession(), true);
});

test("model downloads require the protected model endpoint on the configured API origin", async () => {
  let authorization;
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    fetchImpl: async (_url, options) => { authorization = options.headers.get("Authorization"); return response(); },
    createObjectURL: () => "blob:test-model"
  });
  client.setToken("a.b.c");
  assert.equal(await client.loadModelObjectUrl("https://api.example.test/api/models/123"), "blob:test-model");
  assert.equal(authorization, "Bearer a.b.c");
  await assert.rejects(client.loadModelObjectUrl("https://evil.example/api/models/123"), /outside/);
});
