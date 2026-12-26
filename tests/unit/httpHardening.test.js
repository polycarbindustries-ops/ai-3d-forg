import test from "node:test";
import assert from "node:assert/strict";
import { applySecurityHeaders, resolvePublicApiOrigin, safePublicError } from "../../server/security/httpHardening.js";

function responseStub() {
  const headers = {};
  return { headers, setHeader(name, value) { headers[name] = value; } };
}

test("canonical API origin accepts HTTPS origins and ignores request host input", () => {
  assert.equal(resolvePublicApiOrigin({ TITAN_PUBLIC_API_ORIGIN: "https://api.example.com" }), "https://api.example.com");
  assert.equal(resolvePublicApiOrigin({}), "https://ai-3d-forg.onrender.com");
});

test("canonical API origin rejects insecure or URL-like values", () => {
  for (const value of ["http://api.example.com", "https://user:pass@example.com", "https://example.com/path", "https://example.com/?x=1", "not a url"]) {
    assert.throws(() => resolvePublicApiOrigin({ TITAN_PUBLIC_API_ORIGIN: value }), /HTTPS origin/);
  }
});

test("sets defensive response headers and enables HSTS only by explicit production configuration", () => {
  const res = responseStub();
  applySecurityHeaders(res, { env: { NODE_ENV: "production", TITAN_ENABLE_HSTS: "true" } });
  assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(res.headers["X-Frame-Options"], "DENY");
  assert.equal(res.headers["Content-Security-Policy"], "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  assert.match(res.headers["Strict-Transport-Security"], /max-age=31536000/);
  const dev = responseStub();
  applySecurityHeaders(dev, { env: { NODE_ENV: "development", TITAN_ENABLE_HSTS: "true" } });
  assert.equal(dev.headers["Strict-Transport-Security"], undefined);
});

test("public errors do not expose internal exception details", () => {
  const result = safePublicError();
  assert.equal(result.error, "request_failed");
  assert.doesNotMatch(JSON.stringify(result), /token|stack|secret|provider/i);
});
