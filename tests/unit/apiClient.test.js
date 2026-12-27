import test from "node:test";
import assert from "node:assert/strict";
import { apiFetch, getAccessCode, setAccessCode, API_CLIENT_POLICY } from "../../www/js/apiClient.js";

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  setAccessCode("");
});

test("attaches owner authorization without changing response semantics", async () => {
  setAccessCode("local-test-owner-code");
  let observed;
  globalThis.fetch = async (_url, options) => {
    observed = options;
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const response = await apiFetch("/api/health");
  assert.equal(response.status, 200);
  assert.equal(observed.headers.get("authorization"), "Bearer local-test-owner-code");
  assert.equal((await response.json()).ok, true);
});

test("retries transient GET response once and then returns success", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls === 1
      ? new Response("busy", { status: 503 })
      : new Response("ready", { status: 200 });
  };
  const response = await apiFetch("/api/health", { retryBaseDelayMs: 0 });
  assert.equal(response.status, 200);
  assert.equal(calls, 2);
});

test("never retries mutating POST requests", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response("busy", { status: 503 });
  };
  const response = await apiFetch("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message: "test" }),
    retryBaseDelayMs: 0
  });
  assert.equal(response.status, 503);
  assert.equal(calls, 1);
});

test("bounds retries and preserves caller-provided headers", async () => {
  let calls = 0;
  globalThis.fetch = async (_url, options) => {
    calls += 1;
    assert.equal(options.headers.get("x-trace-id"), "trace-1");
    return new Response("busy", { status: 503 });
  };
  const response = await apiFetch("/api/health", {
    headers: { "x-trace-id": "trace-1" },
    retries: 99,
    retryBaseDelayMs: 0
  });
  assert.equal(response.status, 503);
  assert.equal(calls, API_CLIENT_POLICY.maxGetRetries + 1);
});

test("does not retry caller-aborted requests", async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error("should not run"); };
  await assert.rejects(
    apiFetch("/api/health", { signal: controller.signal }),
    error => error.name === "AbortError"
  );
  assert.equal(calls, 0);
});

test("access code remains memory-backed when browser storage is unavailable", () => {
  setAccessCode("memory-only");
  assert.equal(getAccessCode(), "memory-only");
});


test("supports a bounded long timeout for 3D generation requests", () => {
  assert.equal(API_CLIENT_POLICY.maxTimeoutMs, 600_000);
  assert.equal(API_CLIENT_POLICY.timeoutMs, 25_000);
});

test("converts a timed-out POST into a clear timeout error without retrying", async () => {
  let calls = 0;
  globalThis.fetch = (_url, options) => {
    calls += 1;
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("aborted by timeout")), { once: true });
    });
  };
  await assert.rejects(
    apiFetch("/api/image-to-3d", {
      method: "POST",
      timeoutMs: 5,
      body: "{}"
    }),
    error => error.name === "TimeoutError" && /5 ms/.test(error.message)
  );
  assert.equal(calls, 1);
});
