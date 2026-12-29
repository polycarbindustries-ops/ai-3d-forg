import test from "node:test";
import assert from "node:assert/strict";
import { JungleLudoRooms } from "../../server/jungleLudoRooms.js";

function setup(dice = () => 6) {
  let code = 0;
  const rooms = new JungleLudoRooms({ codeFactory: () => `JUNGLE${++code}`, now: () => 100, dice });
  const host = rooms.createRoom({ displayName: "Host", seed: 7 });
  const guest = rooms.joinRoom(host.code, { displayName: "Guest" });
  const third = rooms.joinRoom(host.code, { displayName: "Third" });
  const fourth = rooms.joinRoom(host.code, { displayName: "Fourth" });
  return { rooms, host, guest, third, fourth };
}

test("seats are assigned by server and session tokens are private and required", () => {
  const rooms = new JungleLudoRooms({ codeFactory: () => "SEAT42", now: () => 1 });
  const host = rooms.createRoom({ playerId: "crimson", displayName: "Host" });
  const guest = rooms.joinRoom(host.code, { playerId: "amber", displayName: "Guest" });
  assert.equal(host.playerId, "amber");
  assert.equal(guest.playerId, "jade");
  assert.equal(rooms.getRoom(host.code).players.amber.displayName, "Host");
  assert.equal(JSON.stringify(rooms.getRoom(host.code)).includes(host.sessionToken), false);
  assert.throws(() => rooms.startMatch(host.code, "not-a-real-session-token"), /Invalid room session token/);
  assert.throws(() => rooms.rollDice(host.code, guest.sessionToken), /not ready for play/);
});

test("only the authenticated host can start the match", () => {
  const { rooms, host, guest } = setup();
  assert.throws(() => rooms.startMatch(host.code, guest.sessionToken), /Only the room host/);
  const started = rooms.startMatch(host.code, host.sessionToken);
  assert.equal(started.status, "playing");
  assert.equal(started.players.azure.isBot, false);
});

test("server dice ignores spoofed client face and uses server roll", () => {
  const { rooms, host } = setup(() => 2);
  rooms.startMatch(host.code, host.sessionToken);
  const rolled = rooms.rollDice(host.code, host.sessionToken, 6);
  assert.equal(rolled.face, 2);
  assert.deepEqual(rolled.legalMoves, []);
  assert.throws(() => rooms.submitTurn(host.code, host.sessionToken, "amber-1", 6), /Illegal pawn move/);
  const moved = rooms.submitTurn(host.code, host.sessionToken);
  assert.equal(moved.game.lastMove.face, 2);
});

test("disconnect invalidates the token and transfers the seat to a named bot", () => {
  const { rooms, host, guest } = setup();
  rooms.startMatch(host.code, host.sessionToken);
  const updated = rooms.disconnectPlayer(host.code, guest.sessionToken);
  assert.equal(updated.players.jade.isBot, true);
  assert.equal(updated.players.jade.connected, false);
  assert.equal(updated.players.jade.displayName, "Fern the Fox");
  assert.ok(updated.game.botPlayers.includes("jade"));
  assert.throws(() => rooms.startMatch(host.code, guest.sessionToken), /Invalid room session token/);
});

test("bot takeover helper advances a disconnected player's turn", () => {
  const { rooms, host, guest } = setup();
  rooms.startMatch(host.code, host.sessionToken);
  rooms.disconnectPlayer(host.code, host.sessionToken);
  assert.throws(() => rooms.playBotTurn(host.code), /Current seat is not controlled by a bot/);
  const turn = rooms.getRoom(host.code).game.turnIndex;
  assert.equal(turn, 0);
  const { rooms: botRooms, host: botHost } = setup();
  botRooms.startMatch(botHost.code, botHost.sessionToken);
  botRooms.disconnectPlayer(botHost.code, botHost.sessionToken);
  const after = botRooms.playBotTurn(botHost.code);
  assert.ok(after.game.turnNumber >= 2);
  assert.equal(after.players.amber.displayName, "Mango the Monkey");
});
