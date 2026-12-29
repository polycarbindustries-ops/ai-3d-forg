import { sanitizeRoomCode, isValidRoomCode } from "./jungleOnlineClient.js";

export const JUNGLE_INVITE_BASE_URL = "https://polycarbindustries-ops.github.io/ai-3d-forg/jungle-ludo/";

export function createJungleInviteLink(roomCode, baseUrl = JUNGLE_INVITE_BASE_URL) {
  const raw = String(roomCode ?? "");
  const compact = raw.replace(/[\\s-]/g, "");
  const code = sanitizeRoomCode(raw);
  if (!/^[a-z0-9\\s-]+$/i.test(raw) || compact.length > 6 || !isValidRoomCode(code)) {
    throw new Error("A valid 4–6 character room code is required.");
  }
  const url = new URL(baseUrl);
  url.searchParams.set("room", code);
  return url.href;
}

export function parseJungleInviteRoomCode(search = "") {
  const params = new URLSearchParams(search);
  const raw = params.get("room");
  if (!raw || !/^[a-z0-9\\s-]+$/i.test(raw)) return "";
  const compact = raw.replace(/[\\s-]/g, "");
  if (compact.length > 6) return "";
  const code = sanitizeRoomCode(raw);
  return isValidRoomCode(code) ? code : "";
}

export function getPawnHeadingAngle(from, to) {
  if (!from || !to) return 0;
  const dx = Number(to.x) - Number(from.x);
  const dz = Number(to.z) - Number(from.z);
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || (dx === 0 && dz === 0)) return 0;
  return Math.atan2(dx, dz);
}

export function getActiveTurnPulse(elapsedSeconds) {
  const time = Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;
  return 0.5 + 0.5 * Math.sin(time * Math.PI * 2);
}

export function getVictoryCelebrationState(isWon, elapsedSeconds) {
  const elapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  return {
    active: Boolean(isWon),
    crownSpinMultiplier: isWon ? 3.25 : 1,
    particleProgress: isWon ? Math.min(1, elapsed / 1.4) : 0
  };
}
