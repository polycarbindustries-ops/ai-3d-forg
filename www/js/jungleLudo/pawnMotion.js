const clamp01 = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
export function getPawnMotionPhase(tokenId = "") { let hash = 2166136261; for (const character of String(tokenId)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619); return ((hash >>> 0) % 6283) / 1000; }
export function getPawnIdleFrame(elapsedSeconds, phase = 0, baseY = 0.34, baseScale = 0.34) {
  const time = Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0, breath = Math.sin(time * 1.85 + phase), sway = Math.sin(time * 1.22 + phase * 1.31);
  return Object.freeze({ y: baseY + Math.sin(time * 1.75 + phase) * 0.018, scaleX: baseScale * (1 + breath * 0.018), scaleY: baseScale * (1 + breath * 0.028), scaleZ: baseScale * (1 + breath * 0.018), rotationZ: sway * 0.012, headBob: Math.sin(time * 2.3 + phase) * 0.009, headTilt: sway * 0.018, ringPulse: 0.5 + 0.5 * Math.sin(time * 2.35 + phase) });
}
export function getPawnHopFrame(progress, baseScale = 0.34, kind = "move") {
  const p = clamp01(progress), arc = Math.sin(Math.PI * p), anticipation = p < 0.16 ? 1 - p / 0.16 : 0, landing = p > 0.8 ? (p - 0.8) / 0.2 : 0;
  if (kind === "capture") { const reaction = Math.sin(Math.PI * p); return Object.freeze({ yOffset: arc * 0.42, scaleX: baseScale * (1 + reaction * 0.09), scaleY: baseScale * (1 + reaction * 0.14), scaleZ: baseScale * (1 + reaction * 0.09), rotationZ: Math.sin(p * Math.PI * 2) * 0.065 }); }
  return Object.freeze({ yOffset: arc * 0.3, scaleX: baseScale * (1 + anticipation * 0.08 + landing * 0.11), scaleY: baseScale * (1 - anticipation * 0.14 + arc * 0.17 - landing * 0.11), scaleZ: baseScale * (1 + anticipation * 0.08 + landing * 0.11), rotationZ: arc * 0.025 });
}
export const PAWN_PROCEDURAL_MOTION_CONTRACT = Object.freeze({ idle: "breathing-bob-weight-shift-head-ear-when-rig-nodes-exist", move: "parabolic-hop-squash-stretch-directional-yaw", capture: "friendly-startle-pop-leaf-sparkle-return-arc", riggedClipPolicy: "optional-glTF-clips; procedural fallback is authoritative when clips are absent", rootMotion: "game-engine-authoritative", reducedMotion: "short bounded animations; no screen shake required" });
