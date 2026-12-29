import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";
import { boardToWorld, getPathWorldPosition, getPawnAsset, getHudState, PAWN_ASSET_MAP } from "../../www/js/jungleLudo/sceneConfig.js";
import { createGame } from "../../www/js/jungleLudo/gameEngine.js";

test("board coordinates map to centered Three.js X/Z positions", () => {
  assert.deepEqual(boardToWorld({ x: 6.5, y: 6.5 }), { x: 0, y: 0, z: 0 });
  assert.deepEqual(boardToWorld({ x: 0, y: 13 }, 0.25), { x: -3.64, y: 0.25, z: 3.64 });
  assert.deepEqual(getPathWorldPosition(0), { x: -3.64, y: 0.22, z: -3.64 });
  assert.throws(() => getPathWorldPosition(52), RangeError);
});

test("all six pawn GLBs and three scene prop GLBs have safe fallback mappings", () => {
  for (const kind of ["lion", "snake", "monkey", "turtle", "fox", "rat", "jungle_tree", "wooden_dice", "pedestal"]) {
    const asset = getPawnAsset(kind);
    assert.equal(asset.file, PAWN_ASSET_MAP[kind].file);
    assert.equal(typeof asset.fallback, "string");
    assert.ok(asset.file.endsWith(".glb"));
  }
  assert.deepEqual(getPawnAsset("missing"), { file: null, fallback: "pawn" });
});

test("HUD state reflects current player, pending choices, and win status", () => {
  const game = createGame();
  const idle = getHudState(game);
  assert.equal(idle.currentPlayerId, "amber");
  assert.equal(idle.currentPlayerLabel, "Amber");
  assert.equal(idle.canRoll, true);
  const choosing = getHudState(game, ["amber-1", "amber-2"]);
  assert.equal(choosing.canRoll, false);
  assert.deepEqual(choosing.legalMoves, ["amber-1", "amber-2"]);
  game.status = "won";
  game.winner = "amber";
  assert.equal(getHudState(game).status, "won");
  assert.equal(getHudState(game).canRoll, false);
});

test("world path positions follow boardConfig path coordinates", () => {
  for (const tile of BOARD_CONFIG.path) {
    const position = getPathWorldPosition(tile.index);
    assert.equal(position.x, (tile.x - 6.5) * 0.56);
    assert.equal(position.z, (tile.y - 6.5) * 0.56);
  }
});
