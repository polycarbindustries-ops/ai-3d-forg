import test from "node:test";
import assert from "node:assert/strict";
import { createGame, chooseBotMove, rollDice } from "../../www/js/jungleLudo/gameEngine.js";
import { getAudioState } from "../../www/js/jungleLudo/audioState.js";
import { JungleLudoRooms } from "../../server/jungleLudoRooms.js";

test("smart bot chooses a legal move", () => {
  const game = createGame({ seed: 41, botPlayers: ["amber"] });
  const rolled = rollDice(game, 6);
  const choice = chooseBotMove(game, 6);
  assert.ok(rolled.legalMoves.includes(choice));
  assert.equal(choice, "amber-1");
});
test("room lifecycle, four seats and turn validation", () => {
  let sequence = 0;
  const rooms = new JungleLudoRooms({ codeFactory: () => `JUNGLE${++sequence}`, now: () => 100 });
  const created = rooms.createRoom({ playerId: "amber", displayName: "Host", seed: 7 });
  assert.equal(created.status, "waiting");
  rooms.joinRoom(created.code, { playerId: "jade" });
  rooms.joinRoom(created.code, { playerId: "azure" });
  const full = rooms.joinRoom(created.code, { playerId: "crimson" });
  assert.equal(full.status, "playing");
  assert.throws(() => rooms.submitTurn(created.code, "jade", "jade-1", 6), /not this player's turn/);
  assert.throws(() => rooms.submitTurn(created.code, "amber", "amber-99", 6), /Illegal pawn move/);
  const moved = rooms.submitTurn(created.code, "amber", "amber-1", 6);
  assert.equal(moved.game.players[0].tokens[0].progress, 0);
  assert.equal(rooms.removeRoom(created.code), true);
  assert.throws(() => rooms.getRoom(created.code), /Room not found/);
});
test("disconnect marks a seat for bot takeover", () => {
  const rooms = new JungleLudoRooms({ codeFactory: () => "BOT42", now: () => 10 });
  const room = rooms.createRoom({ playerId: "amber", seed: 3 });
  rooms.joinRoom(room.code, { playerId: "jade" });
  rooms.joinRoom(room.code, { playerId: "azure" });
  rooms.joinRoom(room.code, { playerId: "crimson" });
  rooms.submitTurn(room.code, "amber", "amber-1", 6);
  rooms.submitTurn(room.code, "amber", "amber-1", 1);
  const updated = rooms.disconnectPlayer(room.code, "jade");
  assert.equal(updated.players.jade.connected, false);
  assert.equal(updated.players.jade.isBot, true);
  assert.ok(updated.game.botPlayers.includes("jade"));
  const botMoved = rooms.playBotTurn(room.code);
  assert.ok(botMoved.game.turnNumber >= 2);
});
test("SFX mute and ambience controls remain independently represented", () => {
  assert.deepEqual(getAudioState({ sfxMuted: false, ambienceEnabled: true }), { sfxMuted: false, ambienceEnabled: true });
  assert.deepEqual(getAudioState({ sfxMuted: true, ambienceEnabled: true }), { sfxMuted: true, ambienceEnabled: true });
  assert.deepEqual(getAudioState({ sfxMuted: false, ambienceEnabled: false }), { sfxMuted: false, ambienceEnabled: false });
});
