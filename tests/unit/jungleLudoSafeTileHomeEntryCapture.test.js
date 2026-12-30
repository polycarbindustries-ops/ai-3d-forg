import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, SAFE_TILE_RULES, HOME_ENTRY_RULES, CAPTURE_EVENT_RULES, isSafeTile, getPowerTile } from "../../www/js/jungleLudo/boardConfig.js";
import { createGame, moveToken, rollDice, HOME_ENTRY_PROGRESS, FINISH_PROGRESS } from "../../www/js/jungleLudo/gameEngine.js";

test("safe-tile contract uses global route indices", () => {
  assert.equal(SAFE_TILE_RULES.coordinateSpace, "global-route-index");
  assert.deepEqual([...SAFE_TILE_RULES.indices], [0, 8, 13, 21, 26, 34, 39, 47]);
  for (const index of SAFE_TILE_RULES.indices) assert.equal(isSafeTile(index), true);
  assert.equal(SAFE_TILE_RULES.captureOnLanding, false);
  assert.equal(SAFE_TILE_RULES.powerTilesStillResolve, true);
});

test("safe landing does not capture an opponent sharing the global tile", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 7;
  game.players[1].tokens[0].progress = 47;
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.state.players[1].tokens[0].progress, 45);
  assert.equal(result.events.some(event => event.type === "capture"), false);
});

test("home-entry and finish constants match the engine", () => {
  assert.equal(HOME_ENTRY_RULES.entryProgress, HOME_ENTRY_PROGRESS);
  assert.equal(HOME_ENTRY_RULES.finishProgress, FINISH_PROGRESS);
  assert.equal(HOME_ENTRY_PROGRESS, 52);
  assert.equal(FINISH_PROGRESS, 57);
  assert.equal(HOME_ENTRY_RULES.exactFinishRequired, true);
  assert.equal(HOME_ENTRY_RULES.overshoot, "illegal-move");
});

test("entering the home stretch does not trigger a route Power Tile", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 51;
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.moved, true);
  assert.equal(result.state.players[0].tokens[0].progress, HOME_ENTRY_PROGRESS);
  assert.equal(result.events.some(event => event.type.startsWith("power-")), false);
});

test("exact finish succeeds while overshoot is rejected without moving", () => {
  const exact = createGame();
  exact.players[0].tokens[0].progress = FINISH_PROGRESS - 1;
  const finish = moveToken(exact, "amber-1", 1);
  assert.equal(finish.moved, true);
  assert.equal(finish.state.players[0].tokens[0].finished, true);
  assert.ok(finish.events.some(event => event.type === "finish"));
  const overshoot = createGame();
  overshoot.players[0].tokens[0].progress = FINISH_PROGRESS - 1;
  const rejected = moveToken(overshoot, "amber-1", 2);
  assert.equal(rejected.moved, false);
  assert.equal(rejected.state.players[0].tokens[0].progress, FINISH_PROGRESS - 1);
  assert.equal(rejected.events.length, 0);
});

test("dice faces must be integers from one through six", () => {
  const game = createGame();
  for (const face of [0, 7, 1.5, "6", null]) {
    assert.throws(() => rollDice(game, face), /Dice face must be an integer from 1 to 6/);
  }
});

test("capture event is a soft presentation cue and grants no reward", () => {
  assert.equal(CAPTURE_EVENT_RULES.eventType, "capture");
  assert.equal(CAPTURE_EVENT_RULES.vfx, "soft-leaf-burst");
  assert.equal(CAPTURE_EVENT_RULES.reward, "none");
  assert.equal(CAPTURE_EVENT_RULES.presentationOnly, true);
  const game = createGame();
  game.players[0].tokens[0].progress = 10;
  game.players[1].tokens[0].progress = 50;
  const result = moveToken(game, "amber-1", 1);
  const captures = result.events.filter(event => event.type === "capture");
  assert.equal(captures.length, 1);
  assert.equal(captures[0].vfx, "soft-leaf-burst");
  assert.equal(captures[0].capturedPlayerId, "jade");
  assert.equal(captures[0].capturedTokenId, "jade-1");
  assert.equal(result.state.players[1].tokens[0].progress, -1);
  assert.equal(Object.hasOwn(captures[0], "reward"), false);
  assert.equal(Object.hasOwn(captures[0], "score"), false);
  assert.equal(Object.hasOwn(captures[0], "currency"), false);
});

test("capture does not bypass normal turn ownership", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 10;
  game.players[1].tokens[0].progress = 49;
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.state.turnIndex, 1);
  assert.equal(result.state.consecutiveSixes, 0);
});

test("safe and power tile indices stay within the shared route", () => {
  assert.ok(SAFE_TILE_RULES.indices.every(index => Number.isInteger(index) && index >= 0 && index < BOARD_CONFIG.pathLength));
  assert.ok(BOARD_CONFIG.powerTiles.every(tile => tile.index >= 0 && tile.index < BOARD_CONFIG.pathLength));
  assert.equal(getPowerTile(52), null);
});
