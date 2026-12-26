const DEFAULT_PUBLIC_API_ORIGIN = "https://ai-3d-forg.onrender.com";

export function resolvePublicApiOrigin(env = process.env) {
  const raw = typeof env.TITAN_PUBLIC_API_ORIGIN === "string" && env.TITAN_PUBLIC_API_ORIGIN.trim()
    ? env.TITAN_PUBLIC_API_ORIGIN.trim()
    : DEFAULT_PUBLIC_API_ORIGIN;
  let parsed;
  try { parsed = new URL(raw); } catch { throw new TypeError("TITAN_PUBLIC_API_ORIGIN must be a valid HTTPS origin."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
      parsed.pathname !== "/" || parsed.search || parsed.hash ||
      parsed.port && parsed.port !== "443") {
    throw new TypeError("TITAN_PUBLIC_API_ORIGIN must be an HTTPS origin without credentials, path, query, or fragment.");
  }
  return parsed.origin;
}

export function applySecurityHeaders(res, { env = process.env } = {}) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (env.NODE_ENV === "production" && env.TITAN_ENABLE_HSTS === "true") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
}

export function safePublicError() {
  return Object.freeze({
    success: false,
    error: "request_failed",
    message: "The request could not be completed. Please try again."
  });
}
