import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";
import { PAWN_ASSET_MAP, getPawnAsset } from "../../www/js/jungleLudo/sceneConfig.js";
import { createGame, rollSeededDice } from "../../www/js/jungleLudo/gameEngine.js";

test("board route fixture is a closed, unique, orthogonally connected 52-tile loop", () => {
  const path = BOARD_CONFIG.path;
  assert.equal(path.length, 52);
  assert.deepEqual(path.map(tile => tile.index), Array.from({ length: 52 }, (_, index) => index));
  assert.equal(new Set(path.map(({ x, y }) => `${x},${y}`)).size, 52);
  for (let index = 0; index < path.length; index += 1) {
    const current = path[index];
    const next = path[(index + 1) % path.length];
    assert.equal(Math.abs(current.x - next.x) + Math.abs(current.y - next.y), 1,
      `route tiles ${index} and ${next.index} must be adjacent`);
  }
});

test("pawn and environment asset manifest has complete, unique, safe fallback entries", () => {
  const expected = ["lion", "snake", "monkey", "turtle", "fox", "rat", "jungle_tree", "wooden_dice", "pedestal"];
  assert.deepEqual(Object.keys(PAWN_ASSET_MAP), expected);
  const files = Object.values(PAWN_ASSET_MAP).map(asset => asset.file);
  assert.equal(new Set(files).size, expected.length);
  for (const kind of expected) {
    const asset = getPawnAsset(kind);
    assert.equal(asset.file, `${kind}.glb`);
    assert.equal(typeof asset.fallback, "string");
    assert.ok(asset.fallback.length > 0);
  }
  assert.deepEqual(getPawnAsset("unknown-kind"), { file: null, fallback: "pawn" });
});

test("board coordinate lookups reject every out-of-range route index", () => {
  for (const invalid of [-1, 52, 53, 1.5, NaN, "0", null]) {
    assert.equal(BOARD_CONFIG.getTileCoordinate(invalid), null);
  }
  for (let index = 0; index < 52; index += 1) {
    const point = BOARD_CONFIG.getTileCoordinate(index);
    assert.deepEqual(point, { x: BOARD_CONFIG.path[index].x, y: BOARD_CONFIG.path[index].y });
  }
});

test("seeded dice adapter is reproducible and does not mutate its input game", () => {
  const first = createGame({ seed: 0x12345678 });
  const second = createGame({ seed: 0x12345678 });
  const original = structuredClone(first);
  const a = rollSeededDice(first);
  const b = rollSeededDice(second);
  assert.equal(a.face, b.face);
  assert.deepEqual(a.state, b.state);
  assert.deepEqual(first, original);
  assert.ok(a.face >= 1 && a.face <= 6);
  assert.notEqual(a.state.rngState, first.rngState);
});
