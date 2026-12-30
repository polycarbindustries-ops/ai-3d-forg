export const JUNGLE_HUD_MIN_TOUCH_TARGET = 44;

export function getHudLayout(width, height) {
  const w = Number(width), h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return { orientation: "unknown", layout: "compact", columns: 1 };
  const landscape = w > h;
  return landscape
    ? { orientation: "landscape", layout: w >= 900 ? "wide" : "compact", columns: w >= 900 ? 3 : 2 }
    : { orientation: "portrait", layout: h >= 700 ? "standard" : "compact", columns: 1 };
}

export function getHudState(game, { busy = false, connected = false, selectedTokenId = null } = {}) {
  const validGame = Boolean(game && Array.isArray(game.players) && Number.isInteger(game.turnIndex));
  const player = validGame ? game.players[game.turnIndex] : null;
  const active = validGame && game.status === "playing";
  return {
    phase: !validGame ? "unavailable" : game.status,
    activePlayerId: player?.id ?? null,
    turnNumber: validGame ? game.turnNumber : null,
    canRoll: active && !busy && connected && !selectedTokenId,
    canMove: active && !busy && connected && Boolean(selectedTokenId),
    selectedTokenId: typeof selectedTokenId === "string" ? selectedTokenId : null
  };
}

export function getHudAccessibilityMetrics({ width = 0, height = 0, label = "" } = {}) {
  const w = Number(width), h = Number(height);
  return {
    width: Number.isFinite(w) ? Math.max(0, w) : 0,
    height: Number.isFinite(h) ? Math.max(0, h) : 0,
    meetsMinimum: Number.isFinite(w) && Number.isFinite(h) && w >= JUNGLE_HUD_MIN_TOUCH_TARGET && h >= JUNGLE_HUD_MIN_TOUCH_TARGET,
    hasAccessibleName: typeof label === "string" && label.trim().length > 0
  };
}

export function getMotionPreference({ reducedMotion = false, lowEffects = false } = {}) {
  return {
    reducedMotion: Boolean(reducedMotion), lowEffects: Boolean(lowEffects),
    allowCameraShake: !reducedMotion && !lowEffects,
    allowParticles: !lowEffects,
    allowDecorativeLoops: !reducedMotion
  };
}
