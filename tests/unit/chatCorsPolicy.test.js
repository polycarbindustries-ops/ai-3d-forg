import test from "node:test";
import assert from "node:assert/strict";
import { buildCorsHeaders } from "../../server/security/httpPolicy.js";

const githubPagesOrigin = "https://polycarbindustries-ops.github.io";
const allowedOrigins = new Set([githubPagesOrigin]);

test("CORS allows the GitHub Pages app origin", () => {
  const headers = buildCorsHeaders(githubPagesOrigin, allowedOrigins);
  assert.equal(headers["Access-Control-Allow-Origin"], githubPagesOrigin);
  assert.equal(headers.Vary, "Origin");
});

test("CORS permits the exact owner-auth and chat idempotency headers", () => {
  const headers = buildCorsHeaders(githubPagesOrigin, allowedOrigins);
  const allowed = headers["Access-Control-Allow-Headers"].toLowerCase().split(/,\\s*/);
  assert.ok(allowed.includes("authorization"));
  assert.ok(allowed.includes("x-titan-queue-id"));
  assert.ok(allowed.includes("content-type"));
});

test("CORS does not reflect an unapproved origin", () => {
  const headers = buildCorsHeaders("https://example.invalid", allowedOrigins);
  assert.equal(headers["Access-Control-Allow-Origin"], undefined);
});
