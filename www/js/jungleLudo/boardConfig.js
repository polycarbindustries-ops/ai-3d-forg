const perimeter = [];
for (let x = 0; x < 14; x += 1) perimeter.push({ x, y: 0 });
for (let y = 1; y < 14; y += 1) perimeter.push({ x: 13, y });
for (let x = 12; x >= 0; x -= 1) perimeter.push({ x, y: 13 });
for (let y = 12; y >= 1; y -= 1) perimeter.push({ x: 0, y });

const homeStretches = Object.freeze({
  amber: Object.freeze(Array.from({ length: 6 }, (_, i) => ({ x: 6, y: 1 + i }))),
  jade: Object.freeze(Array.from({ length: 6 }, (_, i) => ({ x: 12 - i, y: 6 }))),
  azure: Object.freeze(Array.from({ length: 6 }, (_, i) => ({ x: 6, y: 12 - i }))),
  crimson: Object.freeze(Array.from({ length: 6 }, (_, i) => ({ x: 1 + i, y: 6 })))
});

export const POWER_TILE_RULES = Object.freeze({
  boost: Object.freeze({ steps: 3, overshoot: "no-effect" }),
  swap: Object.freeze({
    targetScope: "active-opponent-route-tokens",
    targetOrder: "highest-progress-then-token-id-ascending",
    noTarget: "no-op"
  }),
  resolutionOrder: Object.freeze(["move", "capture", "power-tile", "turn-transition"])
});

export const TURN_RULES = Object.freeze({
  extraTurnOnSix: true,
  maxConsecutiveSixes: 3,
  thirdConsecutiveSix: "forfeit-turn",
  noLegalMove: "advance-turn",
  powerTileChangesTurnOwner: false
});

export const SAFE_TILE_RULES = Object.freeze({
  coordinateSpace: "global-route-index",
  indices: Object.freeze([0, 8, 13, 21, 26, 34, 39, 47]),
  captureOnLanding: false,
  powerTilesStillResolve: true
});

export const HOME_ENTRY_RULES = Object.freeze({
  entryProgress: 52,
  finishProgress: 57,
  exactFinishRequired: true,
  routePowerTilesAfterEntry: false,
  overshoot: "illegal-move"
});

export const CAPTURE_EVENT_RULES = Object.freeze({
  eventType: "capture",
  vfx: "soft-leaf-burst",
  reward: "none",
  presentationOnly: true
});

const safeTileIndices = SAFE_TILE_RULES.indices;
const powerTiles = Object.freeze([
  ...[5, 18, 31, 44].map(index => Object.freeze({ index, type: "boost", effect: "advance", steps: POWER_TILE_RULES.boost.steps })),
  ...[11, 24, 37, 50].map(index => Object.freeze({ index, type: "swap", effect: "swap" }))
].sort((a, b) => a.index - b.index));

export const BOARD_CONFIG = Object.freeze({
  path: Object.freeze(perimeter.map((point, index) => Object.freeze({ index, ...point }))),
  pathLength: 52,
  players: Object.freeze([
    Object.freeze({ id: "amber", label: "Amber", startIndex: 0, home: "amber", species: "lion" }),
    Object.freeze({ id: "jade", label: "Jade", startIndex: 13, home: "jade", species: "snake" }),
    Object.freeze({ id: "azure", label: "Azure", startIndex: 26, home: "azure", species: "monkey" }),
    Object.freeze({ id: "crimson", label: "Crimson", startIndex: 39, home: "crimson", species: "turtle" })
  ]),
  availablePawnSpecies: Object.freeze(["lion", "snake", "monkey", "turtle", "fox", "rat"]),
  homeStretches,
  crownCave: Object.freeze({ x: 6.5, y: 6.5, radius: 1.5, label: "Crown Cave" }),
  safeTileIndices,
  powerTiles,
  getGlobalTileIndex(playerId, progress) {
    const player = this.players.find(item => item.id === playerId);
    if (!player || !Number.isInteger(progress) || progress < 0 || progress > 51) return null;
    return (player.startIndex + progress) % this.pathLength;
  },
  getTileCoordinate(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.pathLength) return null;
    const { x, y } = this.path[index];
    return { x, y };
  }
});

export function isSafeTile(index) {
  return BOARD_CONFIG.safeTileIndices.includes(index);
}

export function getPowerTile(index) {
  return BOARD_CONFIG.powerTiles.find(tile => tile.index === index) ?? null;
}

export default BOARD_CONFIG;
