import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../../www/js/jungleLudo/gameEngine.js";
import { getHudLayout, getHudState, getHudAccessibilityMetrics, getMotionPreference, JUNGLE_HUD_MIN_TOUCH_TARGET } from "../../www/js/jungleLudo/hudContracts.js";

test("portrait HUD uses a single-column hierarchy with compact fallback", () => {
  assert.deepEqual(getHudLayout(390, 844), { orientation: "portrait", layout: "standard", columns: 1 });
  assert.deepEqual(getHudLayout(360, 640), { orientation: "portrait", layout: "compact", columns: 1 });
});
test("landscape HUD uses two or three columns based on width", () => {
  assert.deepEqual(getHudLayout(844, 390), { orientation: "landscape", layout: "compact", columns: 2 });
  assert.deepEqual(getHudLayout(1280, 720), { orientation: "landscape", layout: "wide", columns: 3 });
});
test("invalid dimensions resolve to a safe compact layout", () => {
  assert.deepEqual(getHudLayout(0, 400), { orientation: "unknown", layout: "compact", columns: 1 });
  assert.deepEqual(getHudLayout(NaN, 400), { orientation: "unknown", layout: "compact", columns: 1 });
});
test("HUD state mapping exposes only valid active-turn controls", () => {
  const game = createGame({ seed: 9 });
  assert.deepEqual(getHudState(game, { connected: true }), { phase: "playing", activePlayerId: "amber", turnNumber: 1, canRoll: true, canMove: false, selectedTokenId: null });
  assert.equal(getHudState(game, { connected: true, selectedTokenId: "amber-1" }).canMove, true);
  assert.equal(getHudState(game, { connected: true, busy: true }).canRoll, false);
  assert.equal(getHudState(null).phase, "unavailable");
});
test("touch target and accessible-name contract uses a 44 CSS pixel minimum", () => {
  assert.equal(JUNGLE_HUD_MIN_TOUCH_TARGET, 44);
  assert.equal(getHudAccessibilityMetrics({ width: 44, height: 44, label: "Roll dice" }).meetsMinimum, true);
  assert.equal(getHudAccessibilityMetrics({ width: 43, height: 44, label: "Roll dice" }).meetsMinimum, false);
  assert.equal(getHudAccessibilityMetrics({ width: 48, height: 48, label: " " }).hasAccessibleName, false);
});
test("reduced-motion and low-effects preferences independently suppress effects", () => {
  assert.deepEqual(getMotionPreference(), { reducedMotion: false, lowEffects: false, allowCameraShake: true, allowParticles: true, allowDecorativeLoops: true });
  assert.equal(getMotionPreference({ reducedMotion: true }).allowCameraShake, false);
  assert.equal(getMotionPreference({ reducedMotion: true }).allowDecorativeLoops, false);
  assert.equal(getMotionPreference({ lowEffects: true }).allowParticles, false);
  assert.equal(getMotionPreference({ lowEffects: true }).allowCameraShake, false);
});
