import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { BOARD_CONFIG } from "../www/js/jungleLudo/boardConfig.js";
import { createGame, moveToken, rollDice, rollSeededDice, chooseBotMove } from "../www/js/jungleLudo/gameEngine.js";

const clone = value => structuredClone(value);
const PLAYER_IDS = BOARD_CONFIG.players.map(player => player.id);
const BOT_NAMES = {
  amber: "Mango the Monkey",
  jade: "Fern the Fox",
  azure: "River the Tiger",
  crimson: "Clover the Parrot"
};
const hashToken = token => createHash("sha256").update(token).digest();
const safeEqual = (left, right) => left?.length === right?.length && timingSafeEqual(left, right);
const newSessionToken = () => randomBytes(32).toString("base64url");
const nextFace = () => randomInt(1, 7);

export class JungleLudoRooms {
  constructor({ codeFactory = () => randomBytes(3).toString("hex").toUpperCase(), now = () => Date.now(), dice = nextFace } = {}) {
    this.rooms = new Map();
    this.codeFactory = codeFactory;
    this.now = now;
    this.dice = dice;
  }

  createRoom({ displayName = "Player", seed = this.now() >>> 0 } = {}) {
    let code;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = String(this.codeFactory()).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      if (candidate.length >= 4 && !this.rooms.has(candidate)) { code = candidate; break; }
    }
    if (!code) throw new Error("Could not allocate a unique room code");
    const playerId = PLAYER_IDS[0];
    const sessionToken = newSessionToken();
    const players = Object.fromEntries(PLAYER_IDS.map(id => [id, null]));
    players[playerId] = { playerId, displayName: this.cleanName(displayName), connected: true, isBot: false };
    const room = {
      code, status: "waiting", createdAt: this.now(), updatedAt: this.now(),
      players, game: createGame({ seed }), hostPlayerId: playerId,
      sessionHashes: new Map([[playerId, hashToken(sessionToken)]]), pendingRoll: null
    };
    this.rooms.set(code, room);
    return { ...this.snapshot(room), sessionToken, playerId };
  }

  joinRoom(code, { displayName = "Player" } = {}) {
    const room = this.requireRoom(code);
    if (room.status !== "waiting") throw new Error("Room is not accepting players");
    const playerId = PLAYER_IDS.find(id => !room.players[id]);
    if (!playerId) throw new Error("Room is full");
    const sessionToken = newSessionToken();
    room.players[playerId] = { playerId, displayName: this.cleanName(displayName), connected: true, isBot: false };
    room.sessionHashes.set(playerId, hashToken(sessionToken));
    room.updatedAt = this.now();
    return { ...this.snapshot(room), sessionToken, playerId };
  }

  startMatch(code, sessionToken) {
    const room = this.requireRoom(code);
    const playerId = this.authenticate(room, sessionToken);
    if (playerId !== room.hostPlayerId) throw new Error("Only the room host can start the match");
    if (room.status !== "waiting") throw new Error("Match has already started");
    for (const id of PLAYER_IDS) {
      if (!room.players[id]) {
        room.players[id] = { playerId: id, displayName: BOT_NAMES[id], connected: false, isBot: true };
        room.game.botPlayers = [...new Set([...room.game.botPlayers, id])];
      }
    }
    room.status = "playing";
    room.updatedAt = this.now();
    return this.snapshot(room);
  }

  rollDice(code, sessionToken) {
    const room = this.requireRoom(code);
    const playerId = this.authenticate(room, sessionToken);
    this.assertActiveTurn(room, playerId);
    if (room.pendingRoll) throw new Error("A dice roll is already pending");
    const face = this.dice();
    if (!Number.isInteger(face) || face < 1 || face > 6) throw new Error("Server dice source returned an invalid face");
    const rolled = rollDice(room.game, face);
    if (rolled.state.lastMove?.type === "three-sixes-forfeit") {
      room.game = rolled.state;
      room.pendingRoll = null;
    } else {
      room.pendingRoll = { playerId, face, legalMoves: rolled.legalMoves, baseGame: room.game, rolledState: rolled.state };
    }
    room.updatedAt = this.now();
    return { room: this.snapshot(room), face, legalMoves: [...rolled.legalMoves] };
  }

  submitTurn(code, sessionToken, tokenId) {
    const room = this.requireRoom(code);
    const playerId = this.authenticate(room, sessionToken);
    this.assertActiveTurn(room, playerId);
    const pending = room.pendingRoll;
    if (!pending || pending.playerId !== playerId) throw new Error("Roll the server dice before moving");
    if (pending.legalMoves.length && !pending.legalMoves.includes(tokenId)) throw new Error("Illegal pawn move");
    if (pending.legalMoves.length) {
      room.game = moveToken(pending.baseGame, tokenId, pending.face).state;
    } else {
      room.game = pending.rolledState;
      room.game.turnIndex = (room.game.turnIndex + 1) % PLAYER_IDS.length;
      room.game.turnNumber += 1;
      room.game.consecutiveSixes = 0;
      room.game.lastMove = { type: "no-legal-move", playerId, face: pending.face };
    }
    room.pendingRoll = null;
    room.updatedAt = this.now();
    if (room.game.status === "won") room.status = "finished";
    return this.snapshot(room);
  }

  disconnectPlayer(code, sessionToken) {
    const room = this.requireRoom(code);
    const playerId = this.authenticate(room, sessionToken);
    const seat = room.players[playerId];
    if (!seat || seat.isBot) throw new Error("Player seat does not exist");
    seat.connected = false;
    seat.isBot = true;
    seat.displayName = BOT_NAMES[playerId];
    room.sessionHashes.delete(playerId);
    room.game.botPlayers = [...new Set([...room.game.botPlayers, playerId])];
    if (room.pendingRoll?.playerId === playerId) room.pendingRoll = null;
    room.updatedAt = this.now();
    return this.snapshot(room);
  }

  playBotTurn(code) {
    const room = this.requireRoom(code);
    if (room.status !== "playing") throw new Error("Room is not ready for play");
    const playerId = PLAYER_IDS[room.game.turnIndex];
    if (!room.game.botPlayers.includes(playerId)) throw new Error("Current seat is not controlled by a bot");
    const rolled = rollSeededDice(room.game);
    if (rolled.state.lastMove?.type === "three-sixes-forfeit") {
      room.game = rolled.state;
    } else {
      const tokenId = chooseBotMove(room.game, rolled.face);
      if (tokenId) {
        const result = moveToken(room.game, tokenId, rolled.face);
        result.state.rngState = rolled.state.rngState;
        room.game = result.state;
      } else {
        room.game = rolled.state;
        room.game.turnIndex = (room.game.turnIndex + 1) % PLAYER_IDS.length;
        room.game.turnNumber += 1;
        room.game.consecutiveSixes = 0;
        room.game.lastMove = { type: "no-legal-move", playerId, face: rolled.face };
      }
    }
    room.updatedAt = this.now();
    if (room.game.status === "won") room.status = "finished";
    return this.snapshot(room);
  }

  authenticate(room, sessionToken) {
    if (typeof sessionToken !== "string" || sessionToken.length < 40 || sessionToken.length > 128) {
      throw new Error("Invalid room session token");
    }
    const supplied = hashToken(sessionToken);
    for (const [playerId, expected] of room.sessionHashes) {
      if (safeEqual(supplied, expected)) return playerId;
    }
    throw new Error("Invalid room session token");
  }

  assertActiveTurn(room, playerId) {
    if (room.status !== "playing") throw new Error("Room is not ready for play");
    if (room.players[playerId]?.isBot || !room.players[playerId]?.connected) throw new Error("Player is not connected to this room");
    if (PLAYER_IDS[room.game.turnIndex] !== playerId) throw new Error("It is not this player's turn");
  }

  cleanName(name) {
    const value = String(name ?? "Player").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 32);
    return value || "Player";
  }

  removeRoom(code) { return this.rooms.delete(String(code).toUpperCase()); }
  getRoom(code) { return this.snapshot(this.requireRoom(code)); }
  requireRoom(code) {
    const normalized = String(code ?? "").toUpperCase();
    const room = this.rooms.get(normalized);
    if (!room) throw new Error("Room not found");
    return room;
  }
  snapshot(room) {
    const { sessionHashes, pendingRoll, ...publicRoom } = room;
    return clone({ ...publicRoom, pendingRoll: pendingRoll ? { playerId: pendingRoll.playerId, face: pendingRoll.face, legalMoves: [...pendingRoll.legalMoves] } : null });
  }
}

export const jungleLudoRooms = new JungleLudoRooms();
