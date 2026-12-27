// Single-owner access gate: access code, rate limits, daily cap, Emergency Stop.
// Counters live in memory and reset on restart. For a stop that survives
// restarts, set TITAN_EMERGENCY_STOP=1 in the server environment.
import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_CODE_LENGTH = 12;

const digest = (value) => createHash("sha256").update(value).digest();

export function createGate(env = process.env, now = () => Date.now()) {
  const perMinute = Number(env.TITAN_RATE_PER_MINUTE) || 10;
  const perDay = Number(env.TITAN_DAILY_LIMIT) || 200;
  const hits = new Map();
  const failures = new Map();
  let day = "";
  let used = 0;
  let stopped = false;

  const recent = (map, key) => {
    const list = (map.get(key) || []).filter((t) => now() - t < 60000);
    map.set(key, list);
    if (map.size > 1000) map.delete(map.keys().next().value);
    return list;
  };

  const deny = (status, code, error) => ({ ok: false, status, code, error });

  function authenticate(req) {
    const expected = env.TITAN_ACCESS_CODE || "";
    if (expected.length < MIN_CODE_LENGTH) {
      return deny(503, "ACCESS_CODE_NOT_CONFIGURED",
        `Set TITAN_ACCESS_CODE (at least ${MIN_CODE_LENGTH} characters) on the server.`);
    }
    // The last X-Forwarded-For entry is the one added by the hosting proxy.
    const ip = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim() ||
      req.socket?.remoteAddress || "unknown";
    const failed = recent(failures, ip);
    if (failed.length >= 5) return deny(429, "TOO_MANY_ATTEMPTS", "Too many wrong codes. Wait a minute.");
    const given = String(req.headers.authorization || "").replace(/^Bearer /, "");
    if (!timingSafeEqual(digest(given), digest(expected))) {
      failed.push(now());
      return deny(401, "UNAUTHORIZED", "Access code is missing or wrong.");
    }
    return { ok: true, ip };
  }

  // For every route that can consume provider quota.
  function authorize(req) {
    const auth = authenticate(req);
    if (!auth.ok) return auth;
    if (isStopped()) return deny(503, "EMERGENCY_STOP", "Emergency Stop is on. No AI calls are being made.");
    const window = recent(hits, auth.ip);
    if (window.length >= perMinute) return deny(429, "RATE_LIMITED", "Too many requests. Wait a minute.");
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== day) { day = today; used = 0; }
    if (used >= perDay) return deny(429, "DAILY_LIMIT", "Daily request limit reached.");
    window.push(now());
    used += 1;
    return { ok: true };
  }

  const isStopped = () => stopped || env.TITAN_EMERGENCY_STOP === "1";
  const setStopped = (value) => { stopped = Boolean(value); };

  return { authenticate, authorize, isStopped, setStopped };
}
