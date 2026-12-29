import test from "node:test";
import assert from "node:assert/strict";
import {
  PROTECTED_AI_ROUTES,
  isProtectedRoute,
  buildCorsHeaders
} from "../../server/security/httpPolicy.js";

test("every AI and advisory POST route is protected", () => {
  for (const route of PROTECTED_AI_ROUTES) {
    assert.equal(isProtectedRoute("POST", route), true, route);
  }
});

test("live public research requires owner authentication", () => {
  assert.equal(isProtectedRoute("POST", "/api/research/live"), true);
  assert.equal(isProtectedRoute("POST", "/api/sprint/bot"), true);
  assert.equal(isProtectedRoute("POST", "/api/sprint/bot/recovery"), false);
  assert.equal(isProtectedRoute("GET", "/api/sprint/bot"), true);
  assert.equal(isProtectedRoute("GET", "/api/sprint/relay"), false);
});

test("private advisory history requires authentication on GET", () => {
  assert.equal(isProtectedRoute("GET", "/api/advisories"), true);
});

test("public diagnostics and health routes are not accidentally protected", () => {
  for (const route of ["/health", "/api/health", "/api/providers", "/api/config", "/api/models/example.glb"]) {
    assert.equal(isProtectedRoute("GET", route), false, route);
  }
});

test("unlisted methods and paths do not become protected by substring matching", () => {
  assert.equal(isProtectedRoute("PUT", "/api/chat"), false);
  assert.equal(isProtectedRoute("GET", "/api/chat"), false);
  assert.equal(isProtectedRoute("POST", "/api/chat/extra"), false);
  assert.equal(isProtectedRoute("OPTIONS", "/api/chat"), false);
});

test("CORS echoes only explicitly allowed origins", () => {
  const allowed = new Set(["https://polycarbindustries-ops.github.io", "capacitor://localhost"]);
  const accepted = buildCorsHeaders("capacitor://localhost", allowed);
  assert.equal(accepted["Access-Control-Allow-Origin"], "capacitor://localhost");
  assert.equal(accepted["Access-Control-Allow-Methods"], "GET, POST, OPTIONS");
  assert.equal(accepted["Access-Control-Allow-Headers"], "Content-Type, Authorization, X-Titan-Queue-Id");
  assert.equal(accepted.Vary, "Origin");
  assert.equal(Object.hasOwn(accepted, "Access-Control-Allow-Credentials"), false);

  const rejected = buildCorsHeaders("https://attacker.example", allowed);
  assert.equal(Object.hasOwn(rejected, "Access-Control-Allow-Origin"), false);
  assert.equal(rejected.Vary, "Origin");
});

test("missing Origin never emits a wildcard CORS grant", () => {
  const headers = buildCorsHeaders(undefined, new Set(["https://example.com"]));
  assert.equal(Object.hasOwn(headers, "Access-Control-Allow-Origin"), false);
  assert.equal(Object.values(headers).includes("*"), false);
});
