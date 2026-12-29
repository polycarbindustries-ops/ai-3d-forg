import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { JungleLudoRooms } from "../../server/jungleLudoRooms.js";
import { createJungleLudoTransport } from "../../server/jungleLudoTransport.js";

class FakeSocket extends EventEmitter {
  constructor() { super(); this.readyState = 1; this.sent = []; }
  send(value) { this.sent.push(JSON.parse(value)); }
  client(message) { this.emit("message", Buffer.from(JSON.stringify(message))); }
  latest(action) { return [...this.sent].reverse().find(item => item.action === action); }
}

function setup() {
  let nextCode = 0;
  const rooms = new JungleLudoRooms({ codeFactory: () => `ROOM${++nextCode}`, now: () => 100, dice: (() => { const faces = [6, 1]; return () => faces.shift() ?? 1; })() });
  const transport = createJungleLudoTransport({ rooms });
  const host = new FakeSocket();
  const guest = new FakeSocket();
  transport.handleConnection(host);
  transport.handleConnection(guest);
  host.client({ action: "create_room", displayName: "Host", seed: 7 });
  const created = host.latest("room_created");
  guest.client({ action: "join_room", code: created.code, displayName: "Guest" });
  return { rooms, transport, host, guest, created, joined: guest.latest("room_joined") };
}

test("create_room and join_room issue private session tokens and broadcast room_state", () => {
  const { host, guest, created, joined, transport } = setup();
  assert.equal(created.playerId, "amber");
  assert.equal(joined.playerId, "jade");
  assert.ok(created.sessionToken.length >= 40);
  assert.ok(joined.sessionToken.length >= 40);
  assert.equal(host.latest("room_state").room.players.jade.displayName, "Guest");
  assert.equal(guest.latest("room_state").room.players.amber.displayName, "Host");
  assert.equal(JSON.stringify(host.latest("room_state")).includes(created.sessionToken), false);
  assert.equal(transport.connectionCount(), 2);
});

test("host-only start, server dice, legal move and room_state request", () => {
  const { host, guest } = setup();
  guest.client({ action: "start_match" });
  assert.match(guest.latest("error").error, /Only the room host/);
  assert.equal(host.latest("room_state").room.status, "waiting");
  host.client({ action: "start_match" });
  assert.equal(host.latest("room_state").room.status, "playing");
  host.client({ action: "roll_dice", face: 1 });
  assert.equal(host.latest("dice_rolled").face, 6);
  assert.deepEqual(host.latest("dice_rolled").legalMoves, ["amber-1", "amber-2", "amber-3", "amber-4"]);
  host.client({ action: "move_token", tokenId: "amber-1", face: 1 });
  assert.equal(host.latest("room_state").room.game.players[0].tokens[0].progress, 0);
  host.client({ action: "roll_dice" });
  host.client({ action: "move_token", tokenId: "amber-1" });
  guest.client({ action: "room_state" });
  assert.equal(guest.latest("room_state").room.game.turnIndex, 1);
});

test("leave_room transfers the active seat to a bot and automatically plays bot turns", () => {
  const { host, guest, rooms, created } = setup();
  host.client({ action: "start_match" });
  host.client({ action: "roll_dice" });
  host.client({ action: "move_token", tokenId: "amber-1" });
  host.client({ action: "roll_dice" });
  host.client({ action: "move_token", tokenId: "amber-1" });
  assert.equal(rooms.getRoom(created.code).game.turnIndex, 1);
  guest.client({ action: "leave_room" });
  const room = rooms.getRoom(created.code);
  assert.equal(guest.latest("room_left").code, created.code);
  assert.equal(room.players.jade.isBot, true);
  assert.equal(room.players.jade.displayName, "Fern the Fox");
  assert.ok(room.game.turnNumber >= 5);
  assert.equal(room.game.turnIndex, 0);
  assert.equal(room.game.botPlayers.includes("jade"), true);
});

test("socket disconnect triggers bot takeover and malformed or oversized messages are rejected", () => {
  const { host, guest, rooms, created } = setup();
  host.client({ action: "start_match" });
  host.client({ action: "roll_dice" });
  host.client({ action: "move_token", tokenId: "amber-1" });
  host.client({ action: "roll_dice" });
  host.client({ action: "move_token", tokenId: "amber-1" });
  guest.emit("close");
  assert.equal(rooms.getRoom(created.code).players.jade.isBot, true);
  host.client({ action: "not_supported" });
  assert.match(host.latest("error").error, /Unsupported/);
  host.emit("message", Buffer.from("{"));
  assert.match(host.latest("error").error, /JSON/);
  host.emit("message", Buffer.alloc(9000, 97));
  assert.match(host.latest("error").error, /too large/);
});
