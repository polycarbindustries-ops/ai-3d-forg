import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, getPowerTile, isSafeTile } from "../../www/js/jungleLudo/boardConfig.js";
import { createGame, getLegalMoves, moveToken, rollDice, FINISH_PROGRESS } from "../../www/js/jungleLudo/gameEngine.js";

test("board exposes a 52-coordinate circular route and four six-cell home stretches", () => {
  assert.equal(BOARD_CONFIG.path.length, 52);
  assert.equal(new Set(BOARD_CONFIG.path.map(point => `${point.x},${point.y}`)).size, 52);
  assert.equal(Object.keys(BOARD_CONFIG.homeStretches).length, 4);
  for (const stretch of Object.values(BOARD_CONFIG.homeStretches)) assert.equal(stretch.length, 6);
  assert.deepEqual(BOARD_CONFIG.crownCave, { x: 6.5, y: 6.5, radius: 1.5, label: "Crown Cave" });
});

test("player start offsets map consistently onto the shared route", () => {
  for (const player of BOARD_CONFIG.players) {
    assert.equal(BOARD_CONFIG.getGlobalTileIndex(player.id, 0), player.startIndex);
    assert.equal(BOARD_CONFIG.getGlobalTileIndex(player.id, 51), (player.startIndex + 51) % 52);
  }
  assert.equal(BOARD_CONFIG.getGlobalTileIndex("missing", 0), null);
});

test("safe zones include all four starts and four marked sanctuary tiles", () => {
  for (const index of [0, 13, 26, 39, 8, 21, 34, 47]) assert.equal(isSafeTile(index), true);
  assert.equal(isSafeTile(5), false);
});

test("boost and swap power tiles expose stable coordinates and effects", () => {
  for (const index of [5, 18, 31, 44]) assert.deepEqual(getPowerTile(index), { index, type: "boost", effect: "advance", steps: 3 });
  for (const index of [11, 24, 37, 50]) assert.deepEqual(getPowerTile(index), { index, type: "swap", effect: "swap" });
  assert.equal(getPowerTile(0), null);
});

test("game creates four players with four base tokens each", () => {
  const game = createGame({ seed: 42 });
  assert.equal(game.players.length, 4);
  assert.ok(game.players.every(player => player.tokens.length === 4 && player.tokens.every(token => token.progress === -1)));
});

test("dice input is deterministic and rejects invalid faces", () => {
  const game = createGame();
  assert.equal(rollDice(game, 4).face, 4);
  assert.throws(() => rollDice(game, 0), RangeError);
  assert.throws(() => rollDice(game, 7), RangeError);
});

test("a six releases a token from base and grants another roll", () => {
  const game = createGame();
  assert.deepEqual(getLegalMoves(game, 5), []);
  const result = moveToken(game, "amber-1", 6);
  assert.equal(result.state.players[0].tokens[0].progress, 0);
  assert.equal(result.state.turnIndex, 0);
});

test("three consecutive sixes forfeit the turn and clear the streak", () => {
  let game = createGame();
  game = rollDice(game, 6).state;
  game = rollDice(game, 6).state;
  const result = rollDice(game, 6);
  assert.equal(result.legalMoves.length, 0);
  assert.equal(result.state.turnIndex, 1);
  assert.equal(result.state.consecutiveSixes, 0);
  assert.equal(result.state.lastMove.type, "three-sixes-forfeit");
});

test("landing on an unsafe opponent tile sends the captured token to base", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 4;
  game.players[1].tokens[0].progress = 44; // jade start 13 + 44 = amber global tile 5
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.state.players[1].tokens[0].progress, -1);
  assert.ok(result.events.some(event => event.type === "capture" && event.vfx === "soft-leaf-burst"));
});

test("safe tile landing does not capture an opponent", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 7; // amber global tile 7; move to sanctuary index 8
  game.players[1].tokens[0].progress = 47; // jade global tile 8
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.state.players[1].tokens[0].progress, 47);
  assert.equal(result.events.some(event => event.type === "capture"), false);
});

test("exact finish is required and all four tokens must finish to win", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = FINISH_PROGRESS - 1;
  assert.equal(getLegalMoves(game, 2).includes("amber-1"), false);
  game.players[0].tokens[0].progress = FINISH_PROGRESS - 2;
  const exact = moveToken(game, "amber-1", 2);
  assert.equal(exact.state.players[0].tokens[0].finished, true);
  assert.equal(exact.state.status, "playing");
  exact.state.turnIndex = 0;
  exact.state.players[0].tokens[0].finished = false;
  exact.state.players[0].tokens[0].progress = FINISH_PROGRESS - 1;
  for (const token of exact.state.players[0].tokens.slice(1)) {
    token.progress = FINISH_PROGRESS;
    token.finished = true;
  }
  const final = moveToken(exact.state, "amber-1", 1);
  assert.equal(final.state.status, "won");
  assert.equal(final.state.winner, "amber");
});

test("bot move selection is stable and prioritizes finishing", async () => {
  const { chooseBotMove } = await import("../../www/js/jungleLudo/gameEngine.js");
  const game = createGame();
  game.players[0].tokens[0].progress = FINISH_PROGRESS - 1;
  assert.equal(chooseBotMove(game, 1), "amber-1");
});
