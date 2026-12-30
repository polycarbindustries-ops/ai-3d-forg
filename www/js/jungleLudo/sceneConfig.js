import { BOARD_CONFIG } from "./boardConfig.js";

export const BOARD_SPACING = 0.56;
export const BOARD_TILE_SIZE = 0.49;
export const PAWN_COLLISION_RADIUS = BOARD_TILE_SIZE * 0.42;

// Shared authored-asset and scene-anchor contract for all six animal pawns.
// GLB roots stay at unit scale and ground contact Y=0; the scene anchor is
// raised to the board surface independently of the asset's authored pivot.
export const PAWN_PRESENTATION_CONTRACT = Object.freeze({
  rootScale: "positive-uniform",
  groundContactY: 0,
  boardAnchorY: 0.22,
  maximumHorizontalPivotOffset: 0.1,
  collisionRadius: PAWN_COLLISION_RADIUS
});

export const SCENE_QUALITY_PROFILES = Object.freeze({
  low: Object.freeze({ pixelRatioCap: 1, antialias: false, shadows: false, shadowMapSize: 0, fireflyCount: 12 }),
  balanced: Object.freeze({ pixelRatioCap: 1.5, antialias: true, shadows: true, shadowMapSize: 512, fireflyCount: 24 }),
  high: Object.freeze({ pixelRatioCap: 2, antialias: true, shadows: true, shadowMapSize: 1024, fireflyCount: 36 })
});

export const BOARD_READABILITY_RULES = Object.freeze({
  normal: Object.freeze({ color: 0xc7aa70, roughness: 0.88, emissive: 0x000000, emissiveIntensity: 0 }),
  safe: Object.freeze({ color: 0x64b89a, roughness: 0.65, emissive: 0x164b35, emissiveIntensity: 0.6 }),
  boost: Object.freeze({ color: 0xe9b63d, roughness: 0.5, emissive: 0x8a4c05, emissiveIntensity: 0.85 }),
  swap: Object.freeze({ color: 0x9c7de5, roughness: 0.5, emissive: 0x39246d, emissiveIntensity: 0.9 })
});

export const CROWN_CAVE_LAYOUT = Object.freeze({
  centerX: 0,
  centerZ: 0,
  baseTopRadius: 1.55,
  baseBottomRadius: 1.75,
  baseHeight: 0.62,
  baseCenterY: 0.28,
  entranceRadius: 0.92,
  entranceTubeRadius: 0.12,
  entranceY: 0.62,
  pedestalY: 0.12,
  pedestalScale: 0.7,
  crownY: 0.9,
  crownBandRadius: 0.38,
  crownBandTubeRadius: 0.075,
  crownSpikeCount: 5,
  crownSpikeRadius: 0.09,
  crownSpikeHeight: 0.28,
  runeCount: 8,
  runeOrbitRadius: 1.35,
  runeY: 0.65,
  runeRadius: 0.12,
  navigationClearanceRadius: 1.9,
  cameraMinimumDistance: 8
});

export const CROWN_CAVE_LIGHTING = Object.freeze({
  entrance: Object.freeze({ color: 0xd0a84c, emissive: 0x8a5b12, emissiveIntensity: 0.8, metalness: 0.65 }),
  crown: Object.freeze({ color: 0xf2c94c, emissive: 0x6b3e08, emissiveIntensity: 0.55, metalness: 0.82, roughness: 0.2 }),
  runes: Object.freeze({ color: 0x6cc6a1, emissive: 0x1a9868, emissiveIntensity: 1.7 })
});

export const CROWN_CAVE_INTERACTION = Object.freeze({
  centerX: CROWN_CAVE_LAYOUT.centerX,
  centerZ: CROWN_CAVE_LAYOUT.centerZ,
  radius: 1.35,
  minimumY: 0,
  maximumY: 1.65
});

export const CROWN_CAVE_SCENE_MANIFEST = Object.freeze([
  Object.freeze({ id: "cave-base", type: "procedural", assetKey: null, fallback: "rock-base", required: true }),
  Object.freeze({ id: "entrance-rim", type: "procedural", assetKey: null, fallback: "stone-rim", required: true }),
  Object.freeze({ id: "central-pedestal", type: "asset", assetKey: "pedestal", fallback: "pedestal", required: true }),
  Object.freeze({ id: "crown-landmark", type: "procedural", assetKey: null, fallback: "crown", required: true }),
  Object.freeze({ id: "cave-runes", type: "procedural", assetKey: null, fallback: "glowing-rune", required: true })
]);

export function isWithinCrownCaveInteraction(point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) return false;
  if (point.y < CROWN_CAVE_INTERACTION.minimumY || point.y > CROWN_CAVE_INTERACTION.maximumY) return false;
  const dx = point.x - CROWN_CAVE_INTERACTION.centerX;
  const dz = point.z - CROWN_CAVE_INTERACTION.centerZ;
  return dx * dx + dz * dz <= CROWN_CAVE_INTERACTION.radius * CROWN_CAVE_INTERACTION.radius;
}

export async function loadCrownCaveAssetWithFallback(assetId, loadAsset, createFallback, onFallback = () => {}) {
  const item = CROWN_CAVE_SCENE_MANIFEST.find(entry => entry.id === assetId);
  if (!item || item.type !== "asset") throw new RangeError("Unknown Crown Cave asset manifest entry");
  if (typeof createFallback !== "function") throw new TypeError("Crown Cave fallback factory is required");
  return loadSceneAssetWithFallback(loadAsset, error => createFallback(item.fallback, error), onFallback);
}

export function getSceneQualityProfile(tier = "balanced") {
  return SCENE_QUALITY_PROFILES[tier] ?? SCENE_QUALITY_PROFILES.balanced;
}

export function getPawnNavigationAnchors() {
  const route = BOARD_CONFIG.path.map(tile => {
    const position = boardToWorld(tile, PAWN_PRESENTATION_CONTRACT.boardAnchorY);
    return Object.freeze({ id: "route-" + tile.index, kind: "route", index: tile.index, ...position, radius: PAWN_COLLISION_RADIUS });
  });
  const homes = Object.entries(BOARD_CONFIG.homeStretches).flatMap(([playerId, points]) =>
    points.map((point, index) => {
      const position = boardToWorld(point, PAWN_PRESENTATION_CONTRACT.boardAnchorY);
      return Object.freeze({ id: "home-" + playerId + "-" + index, kind: "home", playerId, index, ...position, radius: PAWN_COLLISION_RADIUS });
    })
  );
  return Object.freeze([...route, ...homes]);
}

export async function loadSceneAssetWithFallback(loadAsset, createFallback, onFallback = () => {}) {
  if (typeof loadAsset !== "function" || typeof createFallback !== "function") {
    throw new TypeError("Asset loader and fallback factory are required");
  }
  try {
    return await loadAsset();
  } catch (error) {
    onFallback(error);
    return createFallback(error);
  }
}

export const PAWN_ASSET_MAP = Object.freeze({
  lion: Object.freeze({ file: "lion.glb", fallback: "lion" }),
  snake: Object.freeze({ file: "snake.glb", fallback: "snake" }),
  monkey: Object.freeze({ file: "monkey.glb", fallback: "monkey" }),
  turtle: Object.freeze({ file: "turtle.glb", fallback: "turtle" }),
  fox: Object.freeze({ file: "fox.glb", fallback: "fox" }),
  rat: Object.freeze({ file: "rat.glb", fallback: "rat" }),
  jungle_tree: Object.freeze({ file: "jungle_tree.glb", fallback: "tree" }),
  wooden_dice: Object.freeze({ file: "wooden_dice.glb", fallback: "dice" }),
  pedestal: Object.freeze({ file: "pedestal.glb", fallback: "pedestal" })
});

export function boardToWorld(point, y = 0) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new TypeError("A board coordinate with finite x and y is required");
  }
  return {
    x: (point.x - 6.5) * BOARD_SPACING,
    y,
    z: (point.y - 6.5) * BOARD_SPACING
  };
}

export function getPathWorldPosition(index, y = PAWN_PRESENTATION_CONTRACT.boardAnchorY) {
  const point = BOARD_CONFIG.getTileCoordinate(index);
  if (!point) throw new RangeError("Tile index must be between 0 and 51");
  return boardToWorld(point, y);
}

export function getPawnAsset(kind) {
  return PAWN_ASSET_MAP[kind] ?? Object.freeze({ file: null, fallback: "pawn" });
}

export function getPawnHomeWorldPosition(playerId, tokenIndex) {
  const player = BOARD_CONFIG.players.find(item => item.id === playerId);
  if (!player || !Number.isInteger(tokenIndex) || tokenIndex < 0 || tokenIndex > 3) {
    throw new RangeError("Unknown player or pawn index");
  }
  const center = boardToWorld(BOARD_CONFIG.path[player.startIndex], PAWN_PRESENTATION_CONTRACT.boardAnchorY);
  const offsets = [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]];
  return { x: center.x + offsets[tokenIndex][0], y: center.y, z: center.z + offsets[tokenIndex][1] };
}

export function getCameraFraming(aspectRatio) {
  const aspect = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const portrait = aspect < 0.8;
  return Object.freeze({
    fov: portrait ? 47 : 42,
    distanceScale: portrait ? 1.18 : 1
  });
}

export function getHudState(game, pendingMoves = []) {
  const current = BOARD_CONFIG.players[game.turnIndex] ?? null;
  return Object.freeze({
    status: game.status,
    currentPlayerId: current?.id ?? null,
    currentPlayerLabel: current?.label ?? "Game complete",
    legalMoves: Object.freeze([...pendingMoves]),
    canRoll: game.status === "playing" && pendingMoves.length === 0,
    winner: game.winner
  });
}
