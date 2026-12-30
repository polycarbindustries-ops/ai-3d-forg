import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";
import { createGame, getLegalMoves, moveToken } from "../../www/js/jungleLudo/gameEngine.js";
import { JungleLudoRooms } from "../../server/jungleLudoRooms.js";

function roomSetup(faces = [6, 1]) {
  let code = 0;
  const rolls = [...faces];
  const rooms = new JungleLudoRooms({ codeFactory: () => "BATCH" + (++code), now: () => 500, dice: () => rolls.shift() ?? 1 });
  const host = rooms.createRoom({ displayName: "Host", seed: 21 });
  const guest = rooms.joinRoom(host.code, { displayName: "Guest" });
  return { rooms, host, guest };
}

test("jl-076 lobby start fills remaining seats with bots and freezes joining", () => {
  const { rooms, host } = roomSetup();
  const started = rooms.startMatch(host.code, host.sessionToken);
  assert.equal(started.status, "playing");
  assert.equal(Object.values(started.players).filter(Boolean).length, 4);
  assert.equal(started.players.amber.isBot, false);
  assert.equal(started.players.jade.isBot, false);
  assert.equal(started.players.azure.isBot, true);
  assert.throws(() => rooms.joinRoom(host.code), /not accepting players/);
});

test("jl-077 room membership transitions assign unique seats and reject a fifth player", () => {
  let seq = 0;
  const rooms = new JungleLudoRooms({ codeFactory: () => "MEMB" + (++seq), now: () => 10 });
  const host = rooms.createRoom({ displayName: "Host" });
  const a = rooms.joinRoom(host.code, { displayName: "A" });
  const b = rooms.joinRoom(host.code, { displayName: "B" });
  const c = rooms.joinRoom(host.code, { displayName: "C" });
  assert.deepEqual([host.playerId, a.playerId, b.playerId, c.playerId], ["amber", "jade", "azure", "crimson"]);
  assert.throws(() => rooms.joinRoom(host.code), /Room is full/);
  assert.equal(rooms.getRoom(host.code).players.crimson.displayName, "C");
});

test("jl-078 disconnect immediately transfers seat to a bot and invalidates token", () => {
  const { rooms, host, guest } = roomSetup();
  rooms.startMatch(host.code, host.sessionToken);
  const after = rooms.disconnectPlayer(host.code, guest.sessionToken);
  assert.equal(after.players.jade.isBot, true);
  assert.equal(after.players.jade.connected, false);
  assert.ok(after.game.botPlayers.includes("jade"));
  assert.throws(() => rooms.disconnectPlayer(host.code, guest.sessionToken), /Invalid room session token/);
});

test("jl-079 room snapshots are detached and omit private session material", () => {
  const { rooms, host } = roomSetup();
  const first = rooms.getRoom(host.code);
  assert.equal(JSON.stringify(first).includes(host.sessionToken), false);
  first.players.amber.displayName = "tampered";
  first.game.players[0].tokens[0].progress = 42;
  const second = rooms.getRoom(host.code);
  assert.equal(second.players.amber.displayName, "Host");
  assert.equal(second.game.players[0].tokens[0].progress, -1);
  assert.equal(Object.hasOwn(second, "sessionHashes"), false);
});

test("jl-081 board route wraps through 52 unique connected coordinates for every player", () => {
  const path = BOARD_CONFIG.path;
  assert.equal(path.length, 52);
  assert.equal(new Set(path.map(p => p.x + "," + p.y)).size, 52);
  for (let i = 0; i < 52; i += 1) {
    const next = path[(i + 1) % 52];
    assert.equal(Math.abs(path[i].x - next.x) + Math.abs(path[i].y - next.y), 1);
  }
  for (const player of BOARD_CONFIG.players) {
    assert.equal(BOARD_CONFIG.getGlobalTileIndex(player.id, 51), (player.startIndex + 51) % 52);
    assert.equal(BOARD_CONFIG.getGlobalTileIndex(player.id, 52), null);
  }
});

test("jl-082 pawn movement requires a legal token and leaves rejected input immutable", () => {
  const game = createGame({ seed: 123 });
  const original = structuredClone(game);
  assert.deepEqual(getLegalMoves(game, 5), []);
  const rejected = moveToken(game, "amber-1", 5);
  assert.equal(rejected.moved, false);
  assert.deepEqual(game, original);
  const released = moveToken(game, "amber-1", 6);
  assert.equal(released.moved, true);
  assert.equal(released.state.players[0].tokens[0].progress, 0);
});

test("jl-083 boost and swap effects preserve their deterministic rules", () => {
  const boost = createGame();
  boost.players[0].tokens[0].progress = 4;
  const boosted = moveToken(boost, "amber-1", 1);
  assert.equal(boosted.state.players[0].tokens[0].progress, 8);
  assert.ok(boosted.events.some(e => e.type === "power-boost" && e.steps === 3));
  const swap = createGame();
  swap.players[0].tokens[0].progress = 10;
  swap.players[1].tokens[0].progress = 20;
  const swapped = moveToken(swap, "amber-1", 1);
  assert.equal(swapped.state.players[0].tokens[0].progress, 20);
  assert.equal(swapped.state.players[1].tokens[0].progress, 11);
  assert.ok(swapped.events.some(e => e.type === "power-swap"));
});

test("jl-084 unsafe capture returns opponent pawn to base while safe landing protects it", () => {
  const unsafe = createGame();
  unsafe.players[0].tokens[0].progress = 4;
  unsafe.players[1].tokens[0].progress = 44;
  const captured = moveToken(unsafe, "amber-1", 1);
  assert.equal(captured.state.players[1].tokens[0].progress, -1);
  assert.ok(captured.events.some(e => e.type === "capture"));
  const safe = createGame();
  safe.players[0].tokens[0].progress = 7;
  safe.players[1].tokens[0].progress = 47;
  const protectedMove = moveToken(safe, "amber-1", 1);
  assert.equal(protectedMove.state.players[1].tokens[0].progress, 47);
  assert.equal(protectedMove.events.some(e => e.type === "capture"), false);
});

test("jl-085 server turn order retains a six and advances after the next normal move", () => {
  const { rooms, host } = roomSetup([6, 1]);
  rooms.startMatch(host.code, host.sessionToken);
  const six = rooms.rollDice(host.code, host.sessionToken);
  assert.equal(six.face, 6);
  rooms.submitTurn(host.code, host.sessionToken, "amber-1");
  assert.equal(rooms.getRoom(host.code).game.turnIndex, 0);
  const one = rooms.rollDice(host.code, host.sessionToken);
  assert.equal(one.face, 1);
  rooms.submitTurn(host.code, host.sessionToken, "amber-1");
  assert.equal(rooms.getRoom(host.code).game.turnIndex, 1);
});
