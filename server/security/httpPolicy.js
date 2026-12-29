export const PROTECTED_AI_ROUTES = Object.freeze([
  "/api/agent/plan",
  "/api/agent/generate",
  "/api/image-to-3d",
  "/api/image-to-3d-textured",
  "/api/chat",
  "/api/research/live",
  "/api/generate",
  "/api/advisories",
  "/api/sprint/bot",
  "/api/sprint/bot/recovery"
]);

const protectedPostRoutes = new Set(PROTECTED_AI_ROUTES);

export function isProtectedRoute(method, pathname) {
  const normalizedMethod = String(method || "").toUpperCase();
  if (normalizedMethod === "POST") return protectedPostRoutes.has(pathname);
  return normalizedMethod === "GET" && (pathname === "/api/advisories" || pathname === "/api/sprint/bot");
}

export function buildCorsHeaders(origin, allowedOrigins) {
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Titan-Queue-Id",
    "Vary": "Origin"
  };
  if (typeof origin === "string" && origin && allowedOrigins?.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}
