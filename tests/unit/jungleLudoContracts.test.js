import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";
import { createGame, moveToken, rollDice, takeBotTurn, FINISH_PROGRESS } from "../../www/js/jungleLudo/gameEngine.js";
import { deserializeGameState, serializeGameState, GAME_STATE_SCHEMA_VERSION } from "../../www/js/jungleLudo/gameStateCodec.js";
import { GAMEPLAY_EVENT_TYPES, isGameplayEventType } from "../../www/js/jungleLudo/gameEvents.js";
import { boardToWorld } from "../../www/js/jungleLudo/sceneConfig.js";

test("board coordinate contract maps player-relative progress to shared global coordinates", () => {
  assert.equal(BOARD_CONFIG.path.length, 52);
  for (const player of BOARD_CONFIG.players) {
    for (let progress = 0; progress < 52; progress += 1) {
      const globalIndex = BOARD_CONFIG.getGlobalTileIndex(player.id, progress);
      const point = BOARD_CONFIG.getTileCoordinate(globalIndex);
      assert.deepEqual(point, { x: BOARD_CONFIG.path[globalIndex].x, y: BOARD_CONFIG.path[globalIndex].y });
      const world = boardToWorld(point);
      assert.equal(world.x, (point.x - 6.5) * 0.56);
      assert.equal(world.z, (point.y - 6.5) * 0.56);
    }
    assert.equal(BOARD_CONFIG.getGlobalTileIndex(player.id, 52), null);
  }
});

test("versioned game-state codec round-trips detached local game snapshots", () => {
  const game = createGame({ seed: 0x12345678, botPlayers: ["jade", "crimson"] });
  const serialized = serializeGameState(game);
  const envelope = JSON.parse(serialized);
  assert.equal(envelope.schemaVersion, GAME_STATE_SCHEMA_VERSION);
  const restored = deserializeGameState(serialized);
  assert.deepEqual(restored, game);
  assert.notEqual(restored, game);
  restored.players[0].tokens[0].progress = 0;
  assert.equal(game.players[0].tokens[0].progress, -1);
});

test("game-state codec rejects malformed, unsupported, and inconsistent snapshots", () => {
  assert.throws(() => deserializeGameState("{"), /valid JSON/);
  assert.throws(() => deserializeGameState(JSON.stringify({ schemaVersion: 99, game: createGame() })), /Unsupported/);
  const invalidTurn = createGame();
  invalidTurn.turnIndex = 4;
  assert.throws(() => serializeGameState(invalidTurn), /turnIndex/);
  const invalidToken = createGame();
  invalidToken.players[0].tokens[0].progress = 57;
  assert.throws(() => serializeGameState(invalidToken), /token/);
  const withSessionSecret = createGame();
  withSessionSecret.sessionToken = "must-not-serialize";
  assert.throws(() => serializeGameState(withSessionSecret), /unsupported fields/);
  const invalidWinner = createGame();
  invalidWinner.status = "won";
  invalidWinner.winner = "amber";
  assert.throws(() => serializeGameState(invalidWinner), /Won game state/);
  assert.throws(() => deserializeGameState(JSON.stringify({ schemaVersion: 1, game: null })), /object/);
});

test("turn transition matrix preserves extra turns, advances normal/no-move turns, and forfeits third six", () => {
  const six = moveToken(createGame(), "amber-1", 6);
  assert.equal(six.state.turnIndex, 0);
  assert.equal(six.state.consecutiveSixes, 1);

  const normalState = createGame();
  normalState.players[0].tokens[0].progress = 0;
  const normal = moveToken(normalState, "amber-1", 1);
  assert.equal(normal.state.turnIndex, 1);
  assert.equal(normal.state.turnNumber, 2);

  const noMove = takeBotTurn(createGame(), 1);
  assert.equal(noMove.moved, false);
  assert.equal(noMove.state.turnIndex, 1);
  assert.equal(noMove.state.lastMove.type, "no-legal-move");

  let streak = createGame();
  streak = rollDice(streak, 6).state;
  streak = rollDice(streak, 6).state;
  const forfeited = rollDice(streak, 6).state;
  assert.equal(forfeited.turnIndex, 1);
  assert.equal(forfeited.consecutiveSixes, 0);
  assert.equal(forfeited.lastMove.type, "three-sixes-forfeit");
});

test("winning transition records the winner and emits stable finish/win events", () => {
  const game = createGame();
  game.players[0].tokens[0].progress = FINISH_PROGRESS - 1;
  for (const token of game.players[0].tokens.slice(1)) {
    token.progress = FINISH_PROGRESS;
    token.finished = true;
  }
  const result = moveToken(game, "amber-1", 1);
  assert.equal(result.state.status, "won");
  assert.equal(result.state.winner, "amber");
  assert.deepEqual(result.events.map(event => event.type), ["move", "finish", "win"]);
});

test("gameplay event names remain a closed stable set for generated move events", () => {
  assert.deepEqual(GAMEPLAY_EVENT_TYPES, ["move", "finish", "win", "capture", "power-boost", "power-swap"]);
  const boostState = createGame();
  boostState.players[0].tokens[0].progress = 4;
  const boost = moveToken(boostState, "amber-1", 1);
  assert.ok(boost.events.some(event => event.type === "power-boost"));
  const swapState = createGame();
  swapState.players[0].tokens[0].progress = 10;
  swapState.players[1].tokens[0].progress = 0;
  const swap = moveToken(swapState, "amber-1", 1);
  assert.ok(swap.events.some(event => event.type === "power-swap"));
  const captureState = createGame();
  captureState.players[0].tokens[0].progress = 4;
  captureState.players[1].tokens[0].progress = 44;
  const capture = moveToken(captureState, "amber-1", 1);
  assert.ok(capture.events.some(event => event.type === "capture"));
  for (const event of [...boost.events, ...swap.events, ...capture.events]) {
    assert.equal(isGameplayEventType(event.type), true, `unexpected gameplay event type: ${event.type}`);
  }
  assert.equal(isGameplayEventType("session-token"), false);
});
