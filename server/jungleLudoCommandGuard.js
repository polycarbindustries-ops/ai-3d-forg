export function createJungleLudoCommandGuard({ limit = 40, windowMs = 10000, maxIds = 128, now = () => Date.now() } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || !Number.isFinite(windowMs) || windowMs < 1 ||
      !Number.isInteger(maxIds) || maxIds < 1 || typeof now !== "function") {
    throw new TypeError("Invalid Jungle Ludo command guard configuration");
  }
  const windows = new WeakMap();
  const seenBySocket = new WeakMap();
  const validRequestId = value => typeof value === "string" && /^[a-zA-Z0-9._:-]{8,96}$/.test(value);

  return Object.freeze({
    inspect(socket, requestId, fingerprint) {
      if (!socket || (typeof socket !== "object" && typeof socket !== "function")) {
        return { ok: false, reason: "Invalid command connection" };
      }
      if (requestId !== undefined && !validRequestId(requestId)) {
        return { ok: false, reason: "Invalid command requestId" };
      }
      const timestamp = now();
      const recent = (windows.get(socket) || []).filter(time => timestamp - time < windowMs);
      if (recent.length >= limit) {
        windows.set(socket, recent);
        return { ok: false, reason: "Rate limit exceeded; wait before sending another command" };
      }
      recent.push(timestamp);
      windows.set(socket, recent);
      if (requestId === undefined) return { ok: true, tracked: false };
      const previous = seenBySocket.get(socket)?.get(requestId);
      if (previous !== undefined) {
        return previous === fingerprint
          ? { ok: true, duplicate: true }
          : { ok: false, reason: "requestId was already used for a different command" };
      }
      return { ok: true, tracked: true };
    },
    commit(socket, requestId, fingerprint) {
      if (!validRequestId(requestId)) return false;
      let seen = seenBySocket.get(socket);
      if (!seen) { seen = new Map(); seenBySocket.set(socket, seen); }
      seen.set(requestId, fingerprint);
      while (seen.size > maxIds) seen.delete(seen.keys().next().value);
      return true;
    }
  });
}
