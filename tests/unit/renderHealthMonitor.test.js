import test from "node:test";
import assert from "node:assert/strict";
import { checkRenderOnce, runRenderMonitor, formatMonitorSummary } from "../../scripts/render-health-monitor.js";

function response(status, body, headers = {}) {
  return new Response(status === 204 ? null : (typeof body === "string" ? body : JSON.stringify(body)), {
    status,
    headers: { "content-type": typeof body === "string" ? "text/html" : "application/json", ...headers }
  });
}

function readyFetch(url, options = {}) {
  const origin = options.headers?.Origin;
  if (url.endsWith("/health") || url.endsWith("/api/health")) {
    return Promise.resolve(response(200, { success: true, status: "running" }, {
      "access-control-allow-origin": origin || ""
    }));
  }
  if (url.endsWith("/api/providers")) {
    return Promise.resolve(response(200, {
      success: true, decisionPolicy: "advisory-only", autoApply: false, providers: []
    }, { "access-control-allow-origin": origin || "" }));
  }
  if (url.endsWith("/api/config")) {
    return Promise.resolve(response(503, {
      success: false, decisionPolicy: "advisory-only", autoApply: false, errors: ["optional config warning"]
    }));
  }
  if (url.endsWith("/api/advisories")) {
    return Promise.resolve(response(401, { success: false, code: "UNAUTHORIZED", error: "Access code is missing or incorrect." }));
  }
  if (url.endsWith("/api/agent/plan") || (url.endsWith("/api/chat") && options.method === "POST")) {
    return Promise.resolve(response(401, { success: false, code: "UNAUTHORIZED", error: "Access code is missing or incorrect." }));
  }
  if (url.endsWith("/api/chat")) {
    return Promise.resolve(response(204, "", {
      "access-control-allow-origin": origin || "",
      "access-control-allow-headers": "Content-Type, Authorization"
    }));
  }
  if (url === "https://pages.test/") {
    return Promise.resolve(response(200, "<html><title>TITAN BRAIN V50</title></html>"));
  }
  throw new Error("Unexpected URL " + url);
}

test("Render monitor verifies health, advisory policy, CORS and Pages while accepting config warnings", async () => {
  const result = await checkRenderOnce({
    renderBaseUrl: "https://render.test",
    pagesUrl: "https://pages.test/",
    frontendOrigin: "https://pages.test",
    fetchImpl: readyFetch
  });
  assert.equal(result.status, "verified", JSON.stringify(result.checks));
  assert.equal(result.checks.length, 9);
  assert.equal(result.checks.every(item => item.ok), true);
  assert.match(result.checks.find(item => item.name === "Safe config diagnostics").detail, /HTTP 503/);
  assert.equal(result.checks.find(item => item.name === "Owner access-code configuration").ok, true);
});

test("Unavailable Render remains pending after bounded retries without throwing", async () => {
  let calls = 0;
  const result = await runRenderMonitor({
    renderBaseUrl: "https://render.test",
    pagesUrl: "https://pages.test/",
    frontendOrigin: "https://pages.test",
    fetchImpl: async () => { calls += 1; throw new Error("backend asleep"); },
    attempts: 3,
    delayMs: 0,
    wait: async () => {}
  });
  assert.equal(result.status, "pending");
  assert.equal(result.ready, false);
  assert.equal(result.attemptsUsed, 3);
  assert.equal(calls, 27); // nine endpoints attempted on all three retries
});

test("CORS mismatch prevents verified status", async () => {
  const result = await checkRenderOnce({
    renderBaseUrl: "https://render.test",
    pagesUrl: "https://pages.test/",
    frontendOrigin: "https://pages.test",
    fetchImpl: async (url, options = {}) => {
      if (url.endsWith("/api/chat")) return response(204, "", {
        "access-control-allow-origin": "https://wrong-origin.test",
        "access-control-allow-headers": "Content-Type, Authorization"
      });
      return readyFetch(url, options);
    }
  });
  assert.equal(result.status, "pending");
  assert.equal(result.checks.find(item => item.name === "GitHub Pages → Render CORS").ok, false);
});

test("Pending summary is explicit and does not imply backend failure of the entire build", () => {
  const summary = formatMonitorSummary({
    status: "pending", ready: false, checkedAt: "2026-12-27T00:00:00.000Z",
    attemptsUsed: 4, renderBaseUrl: "https://render.test", pagesUrl: "https://pages.test/",
    checks: [{ name: "Render /health", ok: false, detail: "timeout" }]
  });
  assert.match(summary, /Pending \/ Retrying/);
  assert.match(summary, /frontend, unit, build and Android jobs are not blocked/);
});

test("missing or undersized owner access code prevents verified monitor status", async () => {
  const result = await checkRenderOnce({
    renderBaseUrl: "https://render.test",
    pagesUrl: "https://pages.test/",
    frontendOrigin: "https://pages.test",
    fetchImpl: async (url, options = {}) => {
      if (url.endsWith("/api/advisories")) {
        return response(503, { success: false, code: "ACCESS_CODE_NOT_CONFIGURED", error: "Owner access code is not configured on the server." });
      }
      return readyFetch(url, options);
    }
  });
  assert.equal(result.status, "pending");
  const ownerCheck = result.checks.find(item => item.name === "Owner access-code configuration");
  assert.equal(ownerCheck.ok, false);
  assert.match(ownerCheck.detail, /ACCESS_CODE_NOT_CONFIGURED/);
});

test("Agent plan and Chat POST routes reject unauthenticated probes before doing work", async () => {
  const seen = [];
  const result = await checkRenderOnce({
    renderBaseUrl: "https://render.test",
    pagesUrl: "https://pages.test/",
    frontendOrigin: "https://pages.test",
    fetchImpl: async (url, options = {}) => {
      if (url.endsWith("/api/agent/plan") || (url.endsWith("/api/chat") && options.method === "POST")) {
        seen.push({ url, method: options.method, authorization: new Headers(options.headers).get("authorization"), body: options.body });
        return response(401, { success: false, code: "UNAUTHORIZED", error: "Access code is missing or incorrect." });
      }
      return readyFetch(url, options);
    }
  });
  assert.equal(seen.length, 2);
  assert.equal(seen.every(item => item.method === "POST" && !item.authorization), true);
  assert.equal(result.checks.find(item => item.name === "AI Agent plan owner gate").ok, true);
  assert.equal(result.checks.find(item => item.name === "AI Chat owner gate").ok, true);
});

test("Agent and Chat route probes recognize missing server configuration as pending, not an open route", async () => {
  const result = await checkRenderOnce({
    renderBaseUrl: "https://render.test",
    pagesUrl: "https://pages.test/",
    frontendOrigin: "https://pages.test",
    fetchImpl: async (url, options = {}) => {
      if (url.endsWith("/api/agent/plan") || (url.endsWith("/api/chat") && options.method === "POST") || url.endsWith("/api/advisories")) {
        return response(503, { success: false, code: "ACCESS_CODE_NOT_CONFIGURED", error: "Owner access code is not configured." });
      }
      return readyFetch(url, options);
    }
  });
  assert.equal(result.checks.find(item => item.name === "AI Agent plan owner gate").ok, true);
  assert.equal(result.checks.find(item => item.name === "AI Chat owner gate").ok, true);
  assert.equal(result.checks.find(item => item.name === "Owner access-code configuration").ok, false);
});
