export function transitionWebGLContext(state, event) {
  const current = state || { lost: false, disposed: false };
  if (current.disposed) return current;
  if (event === "lost") return { ...current, lost: true };
  if (event === "restored") return { ...current, lost: false };
  if (event === "dispose") return { ...current, lost: true, disposed: true };
  return current;
}

export function createCleanupRegistry() {
  const cleanups = new Set();
  let disposed = false;
  return {
    add(cleanup) {
      if (typeof cleanup !== "function") return () => {};
      if (disposed) { cleanup(); return () => {}; }
      cleanups.add(cleanup);
      return () => cleanups.delete(cleanup);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const cleanup of [...cleanups].reverse()) {
        try { cleanup(); } catch {}
      }
      cleanups.clear();
    },
    get size() { return cleanups.size; },
    get disposed() { return disposed; }
  };
}

export function formatLastAction(action = {}) {
  const actor = String(action.actor || "Player").trim() || "Player";
  switch (action.type) {
    case "roll": return `${actor} rolled ${Number(action.face) || "?"}`;
    case "power-boost": return `${actor} rolled ${Number(action.face) || "?"} • +3 Power Tile!`;
    case "power-swap": return `${actor} activated Swap Power Tile!`;
    case "capture": return `${actor} captured ${String(action.target || "a pawn")}!`;
    case "bot-takeover": return `${String(action.bot || "Jungle Bot")} took over`;
    case "move": return `${actor} moved a pawn`;
    default: return String(action.label || "Match ready");
  }
}

export function getRematchTransition(mode) {
  if (mode === "online") return { action: "return-to-lobby", mode: "online", resetBoard: false };
  if (mode === "bots") return { action: "reset-match", mode: "bots", resetBoard: true };
  return { action: "reset-match", mode: "local", resetBoard: true };
}

export function getConnectionStatus(phase, connected = false) {
  if (connected || phase === "in_match" || phase === "waiting_host" || phase === "waiting_players") {
    return { state: "live", label: "Live" };
  }
  if (phase === "connecting" || phase === "waking" || phase === "reconnecting") {
    return { state: "waking", label: "Waking server…" };
  }
  return { state: "offline", label: "Offline" };
}

export function getSceneInitializationErrorMessage(error) {
  const message = String(error?.message || error || "Unknown scene initialization error");
  const isWebGLFailure = error?.name === "WebGLRendererError" || /webgl|webgl2|creating webgl context|context creation failed/i.test(message);
  return isWebGLFailure
    ? "3D preview unavailable: this browser could not create a WebGL context. Enable WebGL or try a supported browser."
    : "Jungle board initialization failed: " + message;
}
