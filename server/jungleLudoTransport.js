const MAX_MESSAGE_BYTES = 8 * 1024;
const MAX_BOT_STEPS = 4;
import { createJungleLudoCommandGuard } from "./jungleLudoCommandGuard.js";

const send = (socket, payload) => {
  if (socket.readyState === undefined || socket.readyState === 1) socket.send(JSON.stringify(payload));
};

const roomPayload = room => ({ action: "room_state", room });

export function createJungleLudoTransport({ rooms, maxMessageBytes = MAX_MESSAGE_BYTES, commandLimit = 40, commandWindowMs = 10000, now = () => Date.now() } = {}) {
  if (!rooms) throw new TypeError("A JungleLudoRooms instance is required");
  const commandGuard = createJungleLudoCommandGuard({ limit: commandLimit, windowMs: commandWindowMs, now });
  const connections = new Map();
  const roomSockets = new Map();

  const broadcast = code => {
    const room = rooms.getRoom(code);
    const members = roomSockets.get(code);
    if (!members) return;
    const payload = roomPayload(room);
    for (const socket of members) send(socket, payload);
  };

  const advanceBots = (code, initialRoom) => {
    let room = initialRoom || rooms.getRoom(code);
    for (let step = 0; step < MAX_BOT_STEPS && room.status === "playing"; step += 1) {
      const currentPlayer = room.game.players[room.game.turnIndex]?.id;
      if (!room.game.botPlayers.includes(currentPlayer)) break;
      room = rooms.playBotTurn(code);
      broadcast(code);
    }
    return room;
  };

  const detach = (socket, { takeover = true } = {}) => {
    const connection = connections.get(socket);
    if (!connection) return;
    connections.delete(socket);
    const members = roomSockets.get(connection.code);
    members?.delete(socket);
    if (members && !members.size) roomSockets.delete(connection.code);
    try {
      const room = rooms.disconnectPlayer(connection.code, connection.sessionToken);
      broadcast(connection.code);
      if (takeover) advanceBots(connection.code, room);
    } catch { /* A prior leave or room expiry already invalidated this connection. */ }
  };

  const handleMessage = (socket, raw) => {
    let message;
    try {
      const value = typeof raw === "string" ? raw : raw?.toString?.("utf8");
      if (typeof value !== "string" || Buffer.byteLength(value) > maxMessageBytes) throw new Error("Message is too large");
      message = JSON.parse(value);
      if (!message || typeof message !== "object" || Array.isArray(message)) throw new Error("Invalid message");
    } catch (error) { send(socket, { action: "error", error: error.message || "Invalid JSON message" }); return; }

    const action = String(message.action || "");
    const fingerprintFields = { ...message };
    delete fingerprintFields.requestId;
    const fingerprint = JSON.stringify(fingerprintFields);
    const guard = commandGuard.inspect(socket, message.requestId, fingerprint);
    if (!guard.ok) { send(socket, { action: "error", error: guard.reason }); return; }
    if (guard.duplicate) {
      send(socket, { action: "command_ack", requestId: message.requestId, duplicate: true });
      return;
    }
    const completeCommand = () => {
      if (message.requestId !== undefined) {
        commandGuard.commit(socket, message.requestId, fingerprint);
        send(socket, { action: "command_ack", requestId: message.requestId, duplicate: false });
      }
    };
    try {
      if (action === "create_room") {
        if (connections.has(socket)) throw new Error("Leave the current room before creating another");
        const created = rooms.createRoom({ displayName: message.displayName, seed: message.seed });
        connections.set(socket, { code: created.code, sessionToken: created.sessionToken, playerId: created.playerId });
        if (!roomSockets.has(created.code)) roomSockets.set(created.code, new Set());
        roomSockets.get(created.code).add(socket);
        send(socket, { action: "room_created", code: created.code, playerId: created.playerId, sessionToken: created.sessionToken, room: rooms.getRoom(created.code) });
        broadcast(created.code);
        completeCommand();
        return;
      }
      if (action === "join_room") {
        if (connections.has(socket)) throw new Error("Leave the current room before joining another");
        const joined = rooms.joinRoom(message.code, { displayName: message.displayName });
        connections.set(socket, { code: joined.code, sessionToken: joined.sessionToken, playerId: joined.playerId });
        if (!roomSockets.has(joined.code)) roomSockets.set(joined.code, new Set());
        roomSockets.get(joined.code).add(socket);
        send(socket, { action: "room_joined", code: joined.code, playerId: joined.playerId, sessionToken: joined.sessionToken, room: rooms.getRoom(joined.code) });
        broadcast(joined.code);
        completeCommand();
        return;
      }
      if (action === "room_state") {
        const connection = connections.get(socket);
        if (!connection) throw new Error("Join a room first");
        send(socket, roomPayload(rooms.getRoom(connection.code)));
        completeCommand();
        return;
      }
      const connection = connections.get(socket);
      if (!connection) throw new Error("Join a room first");
      if (action === "start_match") {
        const room = rooms.startMatch(connection.code, connection.sessionToken);
        broadcast(connection.code);
        advanceBots(connection.code, room);
        completeCommand();
      } else if (action === "roll_dice") {
        const result = rooms.rollDice(connection.code, connection.sessionToken);
        send(socket, { action: "dice_rolled", face: result.face, legalMoves: result.legalMoves });
        broadcast(connection.code);
        if (!result.room.pendingRoll) advanceBots(connection.code, result.room);
        completeCommand();
      } else if (action === "move_token") {
        const room = rooms.submitTurn(connection.code, connection.sessionToken, message.tokenId);
        broadcast(connection.code);
        advanceBots(connection.code, room);
        completeCommand();
      } else if (action === "leave_room") {
        const code = connection.code;
        detach(socket);
        send(socket, { action: "room_left", code });
        completeCommand();
      } else { throw new Error("Unsupported Jungle Ludo action"); }
    } catch (error) { send(socket, { action: "error", error: error.message || "Jungle Ludo action failed" }); }
  };

  const handleConnection = socket => {
    socket.on("message", raw => handleMessage(socket, raw));
    socket.on("close", () => detach(socket));
    socket.on("error", () => detach(socket));
  };
  return { handleConnection, broadcast, connectionCount: () => connections.size };
}
