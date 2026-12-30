import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createJungleLudoCommandGuard } from "../../server/jungleLudoCommandGuard.js";
import { JungleLudoRooms } from "../../server/jungleLudoRooms.js";
import { createJungleLudoTransport } from "../../server/jungleLudoTransport.js";

class Socket extends EventEmitter {
  constructor() { super(); this.readyState = 1; this.sent = []; }
  send(value) { this.sent.push(JSON.parse(value)); }
  client(value) { this.emit("message", Buffer.from(JSON.stringify(value))); }
  latest(action) { return [...this.sent].reverse().find(item => item.action === action); }
}

test("jl-075 command guard treats repeated request IDs as idempotent and rejects ID reuse", () => {
  const socket = {};
  const guard = createJungleLudoCommandGuard({ now: () => 100 });
  assert.deepEqual(guard.inspect(socket, "command-0001", '{"action":"roll_dice"}'), { ok: true, tracked: true });
  guard.commit(socket, "command-0001", '{"action":"roll_dice"}');
  assert.deepEqual(guard.inspect(socket, "command-0001", '{"action":"roll_dice"}'), { ok: true, duplicate: true });
  assert.equal(guard.inspect(socket, "command-0001", '{"action":"move_token"}').ok, false);
  assert.equal(guard.inspect(socket, "short", "{}").ok, false);
});

test("jl-075 transport suppresses duplicate room creation and acknowledges the retry", () => {
  let sequence = 0;
  const rooms = new JungleLudoRooms({ codeFactory: () => "IDEM" + (++sequence), now: () => 1 });
  const transport = createJungleLudoTransport({ rooms });
  const socket = new Socket();
  transport.handleConnection(socket);
  const command = { action: "create_room", displayName: "Host", seed: 7, requestId: "create-0001" };
  socket.client(command);
  socket.client(command);
  assert.equal(socket.sent.filter(item => item.action === "room_created").length, 1);
  assert.equal(socket.latest("command_ack").duplicate, true);
  assert.equal(transport.connectionCount(), 1);
});

test("jl-080 command guard enforces a deterministic per-connection sliding window", () => {
  let now = 100;
  const socket = {};
  const guard = createJungleLudoCommandGuard({ limit: 2, windowMs: 50, now: () => now });
  assert.equal(guard.inspect(socket, undefined, "{}").ok, true);
  assert.equal(guard.inspect(socket, undefined, "{}").ok, true);
  assert.match(guard.inspect(socket, undefined, "{}").reason, /Rate limit/);
  now = 151;
  assert.equal(guard.inspect(socket, undefined, "{}").ok, true);
});

test("jl-080 transport rate-limits oversized command bursts without changing room state", () => {
  let now = 0;
  const rooms = new JungleLudoRooms({ codeFactory: () => "RATE1", now: () => now });
  const transport = createJungleLudoTransport({ rooms, commandLimit: 2, commandWindowMs: 100, now: () => now });
  const socket = new Socket();
  transport.handleConnection(socket);
  socket.client({ action: "create_room", displayName: "Host", requestId: "create-0002" });
  socket.client({ action: "room_state", requestId: "state-00002" });
  socket.client({ action: "room_state", requestId: "state-00003" });
  assert.match(socket.latest("error").error, /Rate limit/);
  assert.equal(rooms.rooms.size, 1);
});
