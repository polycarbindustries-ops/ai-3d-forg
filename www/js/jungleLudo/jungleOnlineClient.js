export const DEFAULT_JUNGLE_WS_URL = "wss://ai-3d-forg.onrender.com/ws/jungle-ludo";
const ROOM_CODE_PATTERN = /^[A-Z0-9]{4,6}$/;

export function sanitizeRoomCode(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}
export function isValidRoomCode(value) {
  return ROOM_CODE_PATTERN.test(String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
}
export function resolveJungleWebSocketUrl({ location = globalThis.location, override, query } = {}) {
  const params = query instanceof URLSearchParams ? query : new URLSearchParams(query ?? location?.search ?? "");
  const configured = String(override ?? params.get("jungleWs") ?? params.get("ws") ?? "").trim();
  const target = configured || (location && ["localhost", "127.0.0.1", "::1"].includes(location.hostname)
    ? "/ws/jungle-ludo" : DEFAULT_JUNGLE_WS_URL);
  if (/^wss?:\/\//i.test(target)) return target;
  if (!location?.href) return DEFAULT_JUNGLE_WS_URL;
  const resolved = new URL(target, location.href);
  if (resolved.protocol === "https:") resolved.protocol = "wss:";
  else if (resolved.protocol === "http:") resolved.protocol = "ws:";
  if (!["ws:", "wss:"].includes(resolved.protocol)) throw new Error("WebSocket URL must use ws:// or wss://");
  return resolved.href;
}
const clone = value => value == null ? value : structuredClone(value);
export function getPublicOnlineState(state) {
  const { sessionToken: _privateToken, ...publicState } = state;
  return clone(publicState);
}
export function canRollOnline(state) {
  const room = state?.room;
  if (state?.phase !== "in_match" || !state.connected || state.awaitingServer || !state.playerId || !room || room.pendingRoll) return false;
  return room.game?.status === "playing" && room.game.players?.[room.game.turnIndex]?.id === state.playerId;
}
export function canMoveOnline(state, tokenId) {
  const pending = state?.room?.pendingRoll;
  return canRollPendingOnline(state) && pending.playerId === state.playerId && pending.legalMoves?.includes(tokenId) === true;
}
function canRollPendingOnline(state) {
  return state?.phase === "in_match" && state.connected && !state.awaitingServer && Boolean(state.playerId) &&
    state.room?.game?.status === "playing" &&
    state.room.game.players?.[state.room.game.turnIndex]?.id === state.playerId &&
    Boolean(state.room.pendingRoll);
}
export function detectBotTakeovers(previousRoom, nextRoom) {
  if (!previousRoom || !nextRoom) return [];
  return Object.keys(nextRoom.players ?? {}).flatMap(playerId => {
    const before = previousRoom.players?.[playerId];
    const after = nextRoom.players?.[playerId];
    return before && !before.isBot && after?.isBot
      ? [{ playerId, displayName: after.displayName || "Jungle Bot" }]
      : [];
  });
}

export function createJungleOnlineClient({ WebSocketCtor = globalThis.WebSocket, url, timeoutMs = 45000, onChange = () => {}, timers = globalThis } = {}) {
  let socket = null;
  let sessionToken = null;
  let connectTimer = null;
  let connectPromise = null;
  let resolveConnect = null;
  let rejectConnect = null;
  let disposed = false;
  let commandSequence = 0;
  let state = { phase: "idle", connected: false, roomCode: null, playerId: null, room: null, diceFace: null, error: null, notice: null, awaitingServer: false };
  const publish = patch => {
    state = { ...state, ...patch };
    onChange(getPublicOnlineState(state));
  };
  const clearConnectTimer = () => { if (connectTimer !== null) timers.clearTimeout(connectTimer); connectTimer = null; };
  const send = payload => {
    if (!socket || socket.readyState !== 1) throw new Error("Jungle server is not connected. Tap Retry to reconnect.");
    socket.send(JSON.stringify(payload));
  };
  const failConnection = message => {
    clearConnectTimer();
    const error = message || "Jungle server is unavailable. You can continue with a local mode.";
    publish({ phase: "error", connected: false, error, awaitingServer: false, notice: "Connecting to Jungle server — free server may take 15–40s to wake up..." });
    rejectConnect?.(new Error(error));
    resolveConnect = null; rejectConnect = null; connectPromise = null;
  };
  const handleMessage = event => {
    let message;
    try { message = JSON.parse(typeof event.data === "string" ? event.data : String(event.data)); }
    catch { publish({ error: "Received an unreadable server response." }); return; }
    if (message.action === "command_ack") {
      publish({ awaitingServer: false });
      return;
    }
    if (message.action === "room_created" || message.action === "room_joined") {
      sessionToken = message.sessionToken;
      const room = message.room;
      const playerId = message.playerId;
      publish({ phase: room?.status === "playing" ? "in_match" : playerId === room?.hostPlayerId ? "waiting_host" : "waiting_players",
        roomCode: message.code, playerId, room, error: null, awaitingServer: false, diceFace: null,
        notice: message.action === "room_created" ? "Room created. Share the code with another player." : "Joined the jungle room." });
      return;
    }
    if (message.action === "room_state") {
      const takeovers = detectBotTakeovers(state.room, message.room);
      publish({ phase: message.room?.status === "playing" ? "in_match" :
        state.playerId === message.room?.hostPlayerId ? "waiting_host" : "waiting_players",
        room: message.room, awaitingServer: false, error: null,
        notice: takeovers.length ? takeovers.map(item => `${item.displayName} took over ${item.playerId}'s seat.`).join(" ") : state.notice });
      return;
    }
    if (message.action === "dice_rolled") {
      publish({ diceFace: message.face, error: null });
      return;
    }
    if (message.action === "room_left") {
      sessionToken = null;
      publish({ phase: "left", connected: false, roomCode: null, playerId: null, room: null, awaitingServer: false, notice: "You left the online room." });
      return;
    }
    if (message.action === "error") {
      publish({ error: message.error || "Jungle server rejected that action.", awaitingServer: false });
    }
  };
  const connect = () => {
    if (disposed) return Promise.reject(new Error("Online client has been closed."));
    if (socket?.readyState === 1) return Promise.resolve();
    if (connectPromise) return connectPromise;
    if (typeof WebSocketCtor !== "function") {
      const error = "WebSocket is not available in this browser. Choose a local mode.";
      publish({ phase: "error", error, connected: false });
      return Promise.reject(new Error(error));
    }
    let target;
    try { target = url || resolveJungleWebSocketUrl(); }
    catch (error) { publish({ phase: "error", error: error.message }); return Promise.reject(error); }
    publish({ phase: "connecting", connected: false, error: null, notice: "Connecting to Jungle server — free server may take 15–40s to wake up..." });
    connectPromise = new Promise((resolve, reject) => { resolveConnect = resolve; rejectConnect = reject; });
    try { socket = new WebSocketCtor(target); }
    catch (error) { failConnection(error.message); return connectPromise; }
    socket.onopen = () => {
      clearConnectTimer();
      publish({ connected: true, phase: "idle", error: null, notice: "Connected to Jungle server." });
      resolveConnect?.(); resolveConnect = null; rejectConnect = null; connectPromise = null;
    };
    socket.onmessage = handleMessage;
    socket.onerror = () => failConnection("Could not reach the Jungle server. Retry or switch to a local mode.");
    socket.onclose = () => {
      clearConnectTimer();
      if (state.phase !== "left" && !disposed) {
        sessionToken = null;
        publish({ phase: "error", connected: false, roomCode: null, playerId: null, room: null, awaitingServer: false, error: "Connection lost. The server will hand your seat to a jungle bot. Retry or switch to a local mode." });
      }
      rejectConnect?.(new Error("Connection closed before the room server responded."));
      resolveConnect = null; rejectConnect = null; connectPromise = null;
    };
    connectTimer = timers.setTimeout(() => failConnection("Jungle server did not wake in time. Retry or switch to a local mode."), timeoutMs);
    return connectPromise;
  };
  const command = async (action, extra = {}) => {
    await connect();
    const requestId = `jl-${Date.now().toString(36)}-${(++commandSequence).toString(36)}`;
    send({ action, ...extra, requestId });
    publish({ awaitingServer: ["create_room", "join_room", "start_match", "roll_dice", "move_token"].includes(action), error: null });
  };
  return {
    connect,
    createRoom: displayName => command("create_room", { displayName: displayName || "Jungle Explorer" }),
    joinRoom: (code, displayName) => {
      const normalized = sanitizeRoomCode(code);
      if (!isValidRoomCode(code)) return Promise.reject(new Error("Enter a valid 4–6 character room code."));
      return command("join_room", { code: normalized, displayName: displayName || "Jungle Explorer" });
    },
    startMatch: () => command("start_match"),
    rollDice: () => { if (!canRollOnline(state)) return Promise.reject(new Error("It is not your turn to roll.")); return command("roll_dice"); },
    moveToken: tokenId => { if (!canMoveOnline(state, tokenId)) return Promise.reject(new Error("That pawn cannot move on your turn.")); return command("move_token", { tokenId }); },
    requestRoomState: () => command("room_state"),
    leaveRoom: () => {
      if (socket?.readyState === 1 && state.roomCode) {
        try { send({ action: "leave_room" }); } catch {}
      }
      sessionToken = null;
      clearConnectTimer();
      publish({ phase: "left", connected: false, roomCode: null, playerId: null, room: null, awaitingServer: false, notice: "You left the online room." });
      if (socket && socket.readyState < 2) socket.close();
      socket = null; connectPromise = null; resolveConnect = null; rejectConnect = null;
    },
    retry: () => { if (socket && socket.readyState < 2) socket.close(); socket = null; connectPromise = null; return connect(); },
    teardown: () => {
      if (state.roomCode) {
        if (socket?.readyState === 1) { try { send({ action: "leave_room" }); } catch {} }
      }
      sessionToken = null; disposed = true; clearConnectTimer();
      if (socket && socket.readyState < 2) socket.close();
      socket = null;
    },
    getState: () => getPublicOnlineState(state),
    canRoll: () => canRollOnline(state),
    canMove: tokenId => canMoveOnline(state, tokenId)
  };
}
