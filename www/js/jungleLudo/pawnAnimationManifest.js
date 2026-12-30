const PAWN_IDS = Object.freeze(["lion", "snake", "monkey", "turtle", "fox", "rat"]);
const CLIP_STATES = Object.freeze(["idle", "move", "capture"]);

const unavailableClip = Object.freeze({
  status: "unavailable",
  clip: null,
  rig: null,
  source: null,
  licenseStatus: "not-reviewed",
  attribution: null,
  sha256: null
});

const pawnEntries = Object.fromEntries(PAWN_IDS.map(id => [
  id,
  Object.freeze({
    rig: null,
    clips: Object.freeze({
      idle: unavailableClip,
      move: unavailableClip,
      capture: unavailableClip
    })
  })
]));

export const PAWN_ANIMATION_MANIFEST = Object.freeze({
  schemaVersion: 1,
  format: "glb",
  pawnIds: PAWN_IDS,
  pawns: Object.freeze(pawnEntries)
});

export const ANIMATION_TRANSITION_RULES = Object.freeze({
  states: CLIP_STATES,
  allowedTransitions: Object.freeze([
    "idle>move",
    "move>idle",
    "move>capture",
    "capture>idle",
    "idle>capture"
  ]),
  defaultBlendMs: 120,
  captureBlendMs: 100,
  maximumBlendMs: 180,
  maxConcurrentClipsPerPawn: 1,
  rootMotion: "in-place-only",
  movementAuthority: "game-engine",
  capturePresentation: "brief-non-contact-reaction"
});

export const ANIMATION_COMPRESSION_BUDGETS = Object.freeze({
  maxClipBytes: Object.freeze({ idle: 32768, move: 49152, capture: 49152 }),
  maxBytesPerPawn: 131072,
  maxBytesAllPawns: 786432,
  maxKeyframeRate: 30,
  translationQuantizationBits: 16,
  rotationQuantizationBits: 16,
  maxDurationSeconds: Object.freeze({ idle: 4, move: 1.25, capture: 0.9 })
});

function isSafeRelativeGlbPath(value) {
  return typeof value === "string" &&
    value.length > 0 &&
    value.endsWith(".glb") &&
    !value.startsWith("/") &&
    !value.includes("..") &&
    !/^[a-z]+:\/\//i.test(value);
}

export function validatePawnAnimationManifest(manifest = PAWN_ANIMATION_MANIFEST) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || manifest.schemaVersion !== 1) {
    return ["schemaVersion must be 1"];
  }
  if (manifest.format !== "glb") errors.push("format must be glb");
  if (!Array.isArray(manifest.pawnIds) || manifest.pawnIds.length !== PAWN_IDS.length ||
      PAWN_IDS.some(id => !manifest.pawnIds.includes(id))) {
    errors.push("pawnIds must contain the six supported pawn IDs exactly once");
  }
  if (!manifest.pawns || typeof manifest.pawns !== "object") {
    errors.push("pawns must be an object");
    return errors;
  }

  for (const pawnId of PAWN_IDS) {
    const pawn = manifest.pawns[pawnId];
    if (!pawn || typeof pawn !== "object") {
      errors.push(pawnId + " entry is required");
      continue;
    }
    if (!pawn.clips || typeof pawn.clips !== "object") {
      errors.push(pawnId + " clips object is required");
      continue;
    }
    for (const state of CLIP_STATES) {
      const slot = pawn.clips[state];
      if (!slot || typeof slot !== "object") {
        errors.push(pawnId + "." + state + " clip slot is required");
        continue;
      }
      if (slot.status === "unavailable") {
        if (slot.clip !== null || slot.licenseStatus !== "not-reviewed") {
          errors.push(pawnId + "." + state + " unavailable slot must not reference an asset");
        }
        continue;
      }
      if (slot.status !== "ready") {
        errors.push(pawnId + "." + state + " status must be ready or unavailable");
        continue;
      }
      if (!isSafeRelativeGlbPath(slot.clip)) errors.push(pawnId + "." + state + " clip must be a safe relative GLB path");
      if (typeof slot.rig !== "string" || !slot.rig) errors.push(pawnId + "." + state + " rig ID is required");
      if (typeof slot.source !== "string" || !slot.source) errors.push(pawnId + "." + state + " source is required");
      if (slot.licenseStatus !== "approved") errors.push(pawnId + "." + state + " license must be approved");
      if (typeof slot.attribution !== "string" || !slot.attribution) errors.push(pawnId + "." + state + " attribution is required");
      if (typeof slot.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(slot.sha256)) {
        errors.push(pawnId + "." + state + " SHA-256 digest is required");
      }
    }
  }
  return errors;
}

export function resolvePawnAnimation(pawnId, state, manifest = PAWN_ANIMATION_MANIFEST) {
  if (!PAWN_IDS.includes(pawnId) || !CLIP_STATES.includes(state)) return null;
  const slot = manifest?.pawns?.[pawnId]?.clips?.[state];
  if (!slot || slot.status !== "ready" || slot.licenseStatus !== "approved" ||
      !isSafeRelativeGlbPath(slot.clip) || !slot.rig || !slot.source ||
      !slot.attribution || !/^[a-f0-9]{64}$/i.test(slot.sha256 || "")) return null;
  return slot;
}
