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
  const rooms = new JungleLudoRooms({ codeFactory: () => `JUNGLE${++sequence}`, now: () => 100, dice: () => 6 });
  const created = rooms.createRoom({ displayName: "Host", seed: 7 });
  const jade = rooms.joinRoom(created.code, { displayName: "Jade" });
  rooms.joinRoom(created.code, { displayName: "Azure" });
  rooms.joinRoom(created.code, { displayName: "Crimson" });
  assert.equal(created.status, "waiting");
  assert.equal(rooms.startMatch(created.code, created.sessionToken).status, "playing");
  assert.throws(() => rooms.rollDice(created.code, jade.sessionToken), /not this player's turn/);
  assert.throws(() => rooms.submitTurn(created.code, created.sessionToken, "amber-99"), /Roll the server dice/);
  const moved = rooms.rollDice(created.code, created.sessionToken);
  const result = rooms.submitTurn(created.code, created.sessionToken, moved.legalMoves[0]);
  assert.equal(result.game.players[0].tokens[0].progress, 0);
  assert.equal(rooms.removeRoom(created.code), true);
  assert.throws(() => rooms.getRoom(created.code), /Room not found/);
});
test("disconnect marks a seat for bot takeover", () => {
  let faces = [6, 1];
  const rooms = new JungleLudoRooms({ codeFactory: () => "BOT42", now: () => 10, dice: () => faces.shift() ?? 1 });
  const room = rooms.createRoom({ seed: 3 });
  const jade = rooms.joinRoom(room.code, { displayName: "Jade" });
  rooms.joinRoom(room.code, { displayName: "Azure" });
  rooms.joinRoom(room.code, { displayName: "Crimson" });
  rooms.startMatch(room.code, room.sessionToken);
  const firstRoll = rooms.rollDice(room.code, room.sessionToken);
  rooms.submitTurn(room.code, room.sessionToken, firstRoll.legalMoves[0]);
  const secondRoll = rooms.rollDice(room.code, room.sessionToken);
  rooms.submitTurn(room.code, room.sessionToken, secondRoll.legalMoves[0]);
  const updated = rooms.disconnectPlayer(room.code, jade.sessionToken);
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
