import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_CODE_LENGTH = 16;

const digest = value => createHash("sha256").update(value).digest();
const boundedInteger = (value, fallback, min, max) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
};

export function createGate(env = process.env, now = () => Date.now()) {
  const perMinute = boundedInteger(env.TITAN_RATE_PER_MINUTE, 10, 1, 120);
  const perDay = boundedInteger(env.TITAN_DAILY_LIMIT, 200, 1, 10000);
  const hits = new Map();
  const failures = new Map();
  let day = "";
  let used = 0;
  let stopped = false;

  const recent = (map, key) => {
    const cutoff = now() - 60000;
    const list = (map.get(key) || []).filter(timestamp => timestamp > cutoff);
    map.set(key, list);
    while (map.size > 1000) map.delete(map.keys().next().value);
    return list;
  };
  const deny = (status, code, error) => ({ ok: false, status, code, error });

  function clientKey(req) {
    // Do not trust caller-supplied X-Forwarded-For values for security decisions.
    return String(req.socket?.remoteAddress || "shared-client");
  }

  function authenticate(req) {
    const expected = typeof env.TITAN_ACCESS_CODE === "string" ? env.TITAN_ACCESS_CODE.trim() : "";
    if (expected.length < MIN_CODE_LENGTH) {
      return deny(503, "ACCESS_CODE_NOT_CONFIGURED",
        "Owner access code is not configured on the server.");
    }
    const key = clientKey(req);
    const failed = recent(failures, key);
    if (failed.length >= 5) return deny(429, "TOO_MANY_ATTEMPTS", "Too many failed access-code attempts. Wait one minute.");

    const authorization = String(req.headers?.authorization || "");
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    const given = match?.[1] || "";
    if (!timingSafeEqual(digest(given), digest(expected))) {
      failed.push(now());
      return deny(401, "UNAUTHORIZED", "Access code is missing or incorrect.");
    }
    return { ok: true, key };
  }

  function authorize(req) {
    const auth = authenticate(req);
    if (!auth.ok) return auth;
    if (isStopped()) return deny(503, "EMERGENCY_STOP", "Emergency Stop is enabled. No AI request was started.");

    const window = recent(hits, auth.key);
    if (window.length >= perMinute) return deny(429, "RATE_LIMITED", "Request rate limit reached. Wait one minute.");

    const currentDay = new Date(now()).toISOString().slice(0, 10);
    if (currentDay !== day) { day = currentDay; used = 0; }
    if (used >= perDay) return deny(429, "DAILY_LIMIT", "Daily request limit reached.");

    window.push(now());
    used += 1;
    return { ok: true };
  }

  const isStopped = () => stopped || env.TITAN_EMERGENCY_STOP === "1";
  const setStopped = value => { stopped = Boolean(value); };

  return { authenticate, authorize, isStopped, setStopped };
}
