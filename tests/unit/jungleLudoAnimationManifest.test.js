import test from "node:test";
import assert from "node:assert/strict";
import {
  PAWN_ANIMATION_MANIFEST,
  ANIMATION_TRANSITION_RULES,
  ANIMATION_COMPRESSION_BUDGETS,
  validatePawnAnimationManifest,
  resolvePawnAnimation
} from "../../www/js/jungleLudo/pawnAnimationManifest.js";

const PAWNS = ["lion", "snake", "monkey", "turtle", "fox", "rat"];
const STATES = ["idle", "move", "capture"];

test("animation manifest schema covers all six pawns and three named states", () => {
  assert.deepEqual(validatePawnAnimationManifest(), []);
  assert.deepEqual([...PAWN_ANIMATION_MANIFEST.pawnIds], PAWNS);
  for (const pawnId of PAWNS) {
    assert.deepEqual(Object.keys(PAWN_ANIMATION_MANIFEST.pawns[pawnId].clips), STATES);
  }
});

test("manifest rejects missing pawn states and unreviewed clip references", () => {
  const invalid = {
    ...PAWN_ANIMATION_MANIFEST,
    pawns: {
      ...PAWN_ANIMATION_MANIFEST.pawns,
      lion: {
        ...PAWN_ANIMATION_MANIFEST.pawns.lion,
        clips: {
          ...PAWN_ANIMATION_MANIFEST.pawns.lion.clips,
          idle: {
            status: "unavailable",
            clip: "clips/idle.glb",
            licenseStatus: "not-reviewed"
          }
        }
      }
    }
  };
  const errors = validatePawnAnimationManifest(invalid);
  assert.ok(errors.some(error => error.includes("unavailable slot must not reference an asset")));
});

test("ready clips require safe local paths, rig, source, approved license, attribution and digest", () => {
  const readySlot = {
    status: "ready",
    clip: "animations/lion-idle.glb",
    rig: "lion-rig-v1",
    source: "original approved animation",
    licenseStatus: "approved",
    attribution: "Created in repository",
    sha256: "a".repeat(64)
  };
  const valid = {
    ...PAWN_ANIMATION_MANIFEST,
    pawns: {
      ...PAWN_ANIMATION_MANIFEST.pawns,
      lion: {
        rig: "lion-rig-v1",
        clips: { ...PAWN_ANIMATION_MANIFEST.pawns.lion.clips, idle: readySlot }
      }
    }
  };
  assert.deepEqual(validatePawnAnimationManifest(valid), []);
  for (const unsafePath of ["/absolute/clip.glb", "../clip.glb", "https://example.com/clip.glb"]) {
    const invalid = {
      ...valid,
      pawns: {
        ...valid.pawns,
        lion: { ...valid.pawns.lion, clips: { ...valid.pawns.lion.clips, idle: { ...readySlot, clip: unsafePath } } }
      }
    };
    assert.ok(validatePawnAnimationManifest(invalid).some(error => error.includes("safe relative GLB path")));
  }
});

test("missing or unlicensed animations resolve to the static pawn fallback", () => {
  for (const pawnId of PAWNS) {
    for (const state of STATES) {
      assert.equal(resolvePawnAnimation(pawnId, state), null);
    }
  }
  assert.equal(resolvePawnAnimation("dragon", "idle"), null);
  assert.equal(resolvePawnAnimation("lion", "run"), null);
});

test("resolver only returns a ready and fully licensed local clip", () => {
  const slot = {
    status: "ready",
    clip: "animations/lion-idle.glb",
    rig: "lion-rig-v1",
    source: "original approved animation",
    licenseStatus: "approved",
    attribution: "Created in repository",
    sha256: "b".repeat(64)
  };
  const manifest = {
    ...PAWN_ANIMATION_MANIFEST,
    pawns: {
      ...PAWN_ANIMATION_MANIFEST.pawns,
      lion: { rig: "lion-rig-v1", clips: { ...PAWN_ANIMATION_MANIFEST.pawns.lion.clips, idle: slot } }
    }
  };
  assert.equal(resolvePawnAnimation("lion", "idle", manifest), slot);
  const unlicensed = {
    ...manifest,
    pawns: {
      ...manifest.pawns,
      lion: { ...manifest.pawns.lion, clips: { ...manifest.pawns.lion.clips, idle: { ...slot, licenseStatus: "pending" } } }
    }
  };
  assert.equal(resolvePawnAnimation("lion", "idle", unlicensed), null);
});

test("animation transitions are bounded, single-clip and presentation-only", () => {
  assert.ok(ANIMATION_TRANSITION_RULES.allowedTransitions.includes("idle>move"));
  assert.ok(ANIMATION_TRANSITION_RULES.allowedTransitions.includes("move>capture"));
  assert.ok(ANIMATION_TRANSITION_RULES.allowedTransitions.includes("capture>idle"));
  assert.equal(ANIMATION_TRANSITION_RULES.defaultBlendMs, 120);
  assert.equal(ANIMATION_TRANSITION_RULES.captureBlendMs, 100);
  assert.ok(ANIMATION_TRANSITION_RULES.defaultBlendMs <= ANIMATION_TRANSITION_RULES.maximumBlendMs);
  assert.equal(ANIMATION_TRANSITION_RULES.maxConcurrentClipsPerPawn, 1);
  assert.equal(ANIMATION_TRANSITION_RULES.rootMotion, "in-place-only");
  assert.equal(ANIMATION_TRANSITION_RULES.movementAuthority, "game-engine");
  assert.equal(ANIMATION_TRANSITION_RULES.capturePresentation, "brief-non-contact-reaction");
});

test("animation clip size, duration and keyframe budgets remain mobile-bounded", () => {
  const budgets = ANIMATION_COMPRESSION_BUDGETS;
  assert.deepEqual(budgets.maxClipBytes, { idle: 32768, move: 49152, capture: 49152 });
  assert.equal(Object.values(budgets.maxClipBytes).reduce((sum, value) => sum + value, 0), budgets.maxBytesPerPawn);
  assert.equal(budgets.maxBytesPerPawn * PAWNS.length, budgets.maxBytesAllPawns);
  assert.equal(budgets.maxKeyframeRate, 30);
  assert.equal(budgets.translationQuantizationBits, 16);
  assert.equal(budgets.rotationQuantizationBits, 16);
  assert.ok(budgets.maxDurationSeconds.idle <= 4);
  assert.ok(budgets.maxDurationSeconds.move <= 1.25);
  assert.ok(budgets.maxDurationSeconds.capture <= 0.9);
});
