import { BOARD_CONFIG } from "./boardConfig.js";

export const BOARD_SPACING = 0.56;
export const BOARD_TILE_SIZE = 0.49;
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

export function getPathWorldPosition(index, y = 0.22) {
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
  const center = boardToWorld(BOARD_CONFIG.path[player.startIndex], 0.22);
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
