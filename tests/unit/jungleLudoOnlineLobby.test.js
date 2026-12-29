import test from "node:test";
import { createGame, rollDice } from "../../www/js/jungleLudo/gameEngine.js";
import assert from "node:assert/strict";
import {
  sanitizeRoomCode, isValidRoomCode, resolveJungleWebSocketUrl,
  getPublicOnlineState, canRollOnline, canMoveOnline, detectBotTakeovers,
  createJungleOnlineClient, DEFAULT_JUNGLE_WS_URL
} from "../../www/js/jungleLudo/jungleOnlineClient.js";

test("room code normalization strips separators, uppercases and enforces 4–6 alphanumerics", () => {
  assert.equal(sanitizeRoomCode(" ab-c 12 "), "ABC12");
  assert.equal(sanitizeRoomCode("abc!123456"), "ABC123");
  assert.equal(isValidRoomCode("ab12"), true);
  assert.equal(isValidRoomCode("abc"), false);
  assert.equal(isValidRoomCode("abcdefg"), false);
});

test("WebSocket URL resolves production default, local relative path and explicit override", () => {
  assert.equal(resolveJungleWebSocketUrl({ location: { hostname: "game.example", href: "https://game.example/jungle-ludo/", search: "" } }), DEFAULT_JUNGLE_WS_URL);
  assert.equal(resolveJungleWebSocketUrl({ location: { hostname: "localhost", href: "http://localhost:5173/jungle-ludo/", search: "" } }), "ws://localhost:5173/ws/jungle-ludo");
  assert.equal(resolveJungleWebSocketUrl({ location: { hostname: "game.example", href: "https://game.example/", search: "" }, override: "wss://staging.example/ws" }), "wss://staging.example/ws");
  assert.equal(resolveJungleWebSocketUrl({ location: { hostname: "game.example", href: "https://game.example/", search: "?jungleWs=%2Fcustom" } }), "wss://game.example/custom");
});

test("public state never exposes the private server session token", () => {
  const state = getPublicOnlineState({ phase: "waiting_host", sessionToken: "secret-token-value", roomCode: "AB12" });
  assert.equal("sessionToken" in state, false);
});

test("turn gating allows roll and move only for authenticated local seat", () => {
  const room = { status: "playing", hostPlayerId: "amber", players: {}, game: {
    status: "playing", turnIndex: 0, players: [{ id: "amber" }, { id: "jade" }, { id: "azure" }, { id: "crimson" }]
  }, pendingRoll: null };
  const state = { phase: "in_match", connected: true, playerId: "amber", room };
  assert.equal(canRollOnline(state), true);
  assert.equal(canMoveOnline(state, "amber-1"), false);
  room.pendingRoll = { playerId: "amber", legalMoves: ["amber-1"] };
  assert.equal(canRollOnline(state), false);
  assert.equal(canMoveOnline(state, "amber-1"), true);
  assert.equal(canMoveOnline({ ...state, awaitingServer: true }, "amber-1"), false);
  assert.equal(canRollOnline({ ...state, awaitingServer: true, room: { ...room, pendingRoll: null } }), false);
  assert.equal(canMoveOnline(state, "jade-1"), false);
  assert.equal(canRollOnline({ ...state, playerId: "jade" }), false);
});

test("bot takeover detection creates a named notification", () => {
  const before = { players: { jade: { isBot: false, displayName: "Guest" } } };
  const after = { players: { jade: { isBot: true, displayName: "Fern the Fox" } } };
  assert.deepEqual(detectBotTakeovers(before, after), [{ playerId: "jade", displayName: "Fern the Fox" }]);
});

test("connection wake-up fallback reports retryable offline state", async () => {
  class FakeSocket {
    static instances = [];
    constructor(url) { this.url = url; this.readyState = 0; FakeSocket.instances.push(this); }
    close() { this.readyState = 3; this.onclose?.(); }
    open() { this.readyState = 1; this.onopen?.(); }
    send(value) { this.sent = [...(this.sent || []), JSON.parse(value)]; }
  }
  const callbacks = [];
  const timers = { setTimeout(fn) { callbacks.push(fn); return callbacks.length; }, clearTimeout() {} };
  const client = createJungleOnlineClient({ WebSocketCtor: FakeSocket, url: DEFAULT_JUNGLE_WS_URL, timeoutMs: 10, timers });
  const pending = client.createRoom("Explorer");
  assert.equal(client.getState().phase, "connecting");
  assert.match(client.getState().notice, /free server may take 15–40s/);
  callbacks[0]();
  await assert.rejects(pending, /did not wake in time/);
  assert.equal(client.getState().phase, "error");
  assert.match(client.getState().error, /Retry or switch to a local mode/);
  client.teardown();
});

test("lobby transitions idle → connecting → waiting_host → in_match → left without exposing token", async () => {
  class FakeSocket {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; }
    open() { this.readyState = 1; this.onopen?.(); }
    send(value) { this.sent.push(JSON.parse(value)); }
    close() { this.readyState = 3; this.onclose?.(); }
    message(value) { this.onmessage?.({ data: JSON.stringify(value) }); }
  }
  const timers = { setTimeout() { return 1; }, clearTimeout() {} };
  let socket;
  const client = createJungleOnlineClient({ WebSocketCtor: class extends FakeSocket { constructor(url) { super(url); socket = this; } }, timers });
  assert.equal(client.getState().phase, "idle");
  const pendingCreate = client.createRoom("Host");
  assert.equal(client.getState().phase, "connecting");
  socket.open();
  await pendingCreate;
  socket.message({ action: "room_created", code: "AB12", playerId: "amber", sessionToken: "s".repeat(48),
    room: { status: "waiting", hostPlayerId: "amber", players: { amber: { displayName: "Host", isBot: false } }, game: { status: "playing", turnIndex: 0, players: [{ id: "amber" }] }, pendingRoll: null } });
  assert.equal(client.getState().phase, "waiting_host");
  assert.equal(client.getState().roomCode, "AB12");
  assert.equal("sessionToken" in client.getState(), false);
  socket.message({ action: "room_state", room: { status: "playing", hostPlayerId: "amber", players: { amber: { displayName: "Host", isBot: false } }, game: { status: "playing", turnIndex: 0, players: [{ id: "amber" }] }, pendingRoll: null } });
  assert.equal(client.getState().phase, "in_match");
  client.leaveRoom();
  assert.equal(client.getState().phase, "left");
  assert.equal(client.getState().roomCode, null);
});

test("missing WebSocket reports offline fallback while local gameplay remains independent", async () => {
  const client = createJungleOnlineClient({ WebSocketCtor: null });
  await assert.rejects(client.connect(), /WebSocket is not available/);
  assert.equal(client.getState().phase, "error");
  assert.equal(client.getState().connected, false);
  assert.match(client.getState().error, /Choose a local mode/);
  const localGame = createGame({ seed: 17 });
  const localRoll = rollDice(localGame, 6);
  assert.equal(localGame.players.length, 4);
  assert.ok(localRoll.legalMoves.length > 0);
  client.teardown();
});
