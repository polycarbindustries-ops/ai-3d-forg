import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, POWER_TILE_RULES, TURN_RULES, getPowerTile } from "../../www/js/jungleLudo/boardConfig.js";
import { createGame, moveToken } from "../../www/js/jungleLudo/gameEngine.js";

test("power-tile and turn rule contracts are explicit and stable", () => {
  assert.equal(POWER_TILE_RULES.boost.steps, 3);
  assert.equal(POWER_TILE_RULES.boost.overshoot, "no-effect");
  assert.equal(POWER_TILE_RULES.swap.targetScope, "active-opponent-route-tokens");
  assert.equal(POWER_TILE_RULES.swap.targetOrder, "highest-progress-then-token-id-ascending");
  assert.equal(POWER_TILE_RULES.swap.noTarget, "no-op");
  assert.deepEqual(POWER_TILE_RULES.resolutionOrder, ["move", "capture", "power-tile", "turn-transition"]);
  assert.equal(TURN_RULES.extraTurnOnSix, true);
  assert.equal(TURN_RULES.maxConsecutiveSixes, 3);
  assert.equal(TURN_RULES.thirdConsecutiveSix, "forfeit-turn");
  assert.equal(TURN_RULES.noLegalMove, "advance-turn");
  assert.equal(TURN_RULES.powerTileChangesTurnOwner, false);
});

test("all four boost tiles apply exactly three extra steps", () => {
  for (const index of [5, 18, 31, 44]) {
    const tile = getPowerTile(index);
    assert.equal(tile?.steps, POWER_TILE_RULES.boost.steps);
    const game = createGame();
    game.players[0].tokens[0].progress = index - 1;
    const result = moveToken(game, "amber-1", 1);
    const token = result.state.players[0].tokens[0];
    assert.equal(token.progress, index + POWER_TILE_RULES.boost.steps);
    assert.ok(result.events.some(event =>
      event.type === "power-boost" && event.steps === POWER_TILE_RULES.boost.steps
    ));
    assert.equal(result.state.turnIndex, 1);
  }
});

test("swap selects highest opponent progress, then the lexicographically first token ID", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 10;
  game.players[1].tokens[0].progress = 20;
  game.players[2].tokens[0].progress = 30;
  game.players[2].tokens[1].progress = 30;
  const result = moveToken(game, "amber-1", 1);
  const swap = result.events.find(event => event.type === "power-swap");
  assert.ok(swap);
  assert.equal(swap.targetPlayerId, "azure");
  assert.equal(swap.targetTokenId, "azure-1");
  assert.equal(result.state.players[0].tokens[0].progress, 30);
  assert.equal(result.state.players[2].tokens[0].progress, 11);
  assert.equal(result.state.players[2].tokens[1].progress, 30);
});

test("swap tile safely does nothing when no eligible opponent route pawn exists", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 10;
  for (const player of game.players.slice(1)) {
    for (const token of player.tokens) {
      token.finished = true;
      token.progress = 57;
    }
  }
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.state.players[0].tokens[0].progress, 11);
  assert.equal(result.events.some(event => event.type === "power-swap"), false);
});

test("unsafe-tile capture resolves before swap target selection", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = 10;
  game.players[1].tokens[0].progress = 50;
  game.players[2].tokens[0].progress = 30;
  const result = moveToken(game, "amber-1", 1);
  assert.deepEqual(result.events.map(event => event.type), ["move", "capture", "power-swap"]);
  assert.equal(result.state.players[1].tokens[0].progress, -1);
  assert.equal(result.state.players[0].tokens[0].progress, 30);
  assert.equal(result.state.players[2].tokens[0].progress, 11);
});

test("power-tile effects do not change turn ownership beyond the dice-six rule", () => {
  const normal = createGame();
  normal.players[0].tokens[0].progress = 10;
  const normalMove = moveToken(normal, "amber-1", 1);
  assert.equal(normalMove.state.turnIndex, 1);

  const six = createGame();
  six.players[0].tokens[0].progress = 5;
  six.players[1].tokens[0].progress = 20;
  const extraTurn = moveToken(six, "amber-1", 6);
  assert.ok(extraTurn.events.some(event => event.type === "power-swap"));
  assert.equal(extraTurn.state.turnIndex, 0);
  assert.equal(extraTurn.state.consecutiveSixes, 1);
});

test("power-tile coordinates remain the four boosts and four swaps", () => {
  assert.deepEqual(BOARD_CONFIG.powerTiles.filter(tile => tile.type === "boost").map(tile => tile.index), [5, 18, 31, 44]);
  assert.deepEqual(BOARD_CONFIG.powerTiles.filter(tile => tile.type === "swap").map(tile => tile.index), [11, 24, 37, 50]);
});
