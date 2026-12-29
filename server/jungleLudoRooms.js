import { randomBytes } from "node:crypto";
import { BOARD_CONFIG } from "../www/js/jungleLudo/boardConfig.js";
import { createGame, moveToken, rollDice } from "../www/js/jungleLudo/gameEngine.js";
const clone = value => structuredClone(value);
const PLAYER_IDS = BOARD_CONFIG.players.map(player => player.id);

export class JungleLudoRooms {
  constructor({ codeFactory = () => randomBytes(3).toString("hex").toUpperCase(), now = () => Date.now() } = {}) {
    this.rooms = new Map(); this.codeFactory = codeFactory; this.now = now;
  }
  createRoom({ playerId = "amber", displayName = "Player", seed = this.now() >>> 0 } = {}) {
    if (!PLAYER_IDS.includes(playerId)) throw new RangeError("Unknown Jungle Ludo player seat");
    let code;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = String(this.codeFactory()).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
      if (candidate.length >= 4 && !this.rooms.has(candidate)) { code = candidate; break; }
    }
    if (!code) throw new Error("Could not allocate a unique room code");
    const players = Object.fromEntries(PLAYER_IDS.map(id => [id, null]));
    players[playerId] = { playerId, displayName: String(displayName).slice(0, 32), connected: true, isBot: false };
    const room = { code, status: "waiting", createdAt: this.now(), updatedAt: this.now(), players, game: createGame({ seed }), hostPlayerId: playerId };
    this.rooms.set(code, room); return this.snapshot(room);
  }
  joinRoom(code, { playerId, displayName = "Player" } = {}) {
    const room = this.requireRoom(code);
    if (room.status === "closed") throw new Error("Room is closed");
    if (!PLAYER_IDS.includes(playerId)) throw new RangeError("Unknown Jungle Ludo player seat");
    if (room.players[playerId]?.connected) throw new Error("Player seat is already occupied");
    if (room.status === "playing" && !room.players[playerId]) throw new Error("Room is already in progress");
    room.players[playerId] = { playerId, displayName: String(displayName).slice(0, 32), connected: true, isBot: false };
    if (PLAYER_IDS.every(id => room.players[id])) room.status = "playing";
    room.updatedAt = this.now(); return this.snapshot(room);
  }
  submitTurn(code, playerId, tokenId, face) {
    const room = this.requireRoom(code);
    if (room.status !== "playing") throw new Error("Room is not ready for play");
    const seat = room.players[playerId];
    if (!seat?.connected || seat.isBot) throw new Error("Player is not connected to this room");
    if (BOARD_CONFIG.players[room.game.turnIndex].id !== playerId) throw new Error("It is not this player's turn");
    const rolled = rollDice(room.game, face);
    if (rolled.lastMove?.type === "three-sixes-forfeit") room.game = rolled.state;
    else {
      if (!rolled.legalMoves.includes(tokenId)) throw new Error("Illegal pawn move");
      room.game = moveToken(room.game, tokenId, face).state;
    }
    room.updatedAt = this.now();
    if (room.game.status === "won") room.status = "finished";
    return this.snapshot(room);
  }
  disconnectPlayer(code, playerId) {
    const room = this.requireRoom(code); const seat = room.players[playerId];
    if (!seat) throw new Error("Player seat does not exist");
    seat.connected = false; seat.isBot = true;
    room.game.botPlayers = [...new Set([...room.game.botPlayers, playerId])];
    room.updatedAt = this.now(); return this.snapshot(room);
  }
  removeRoom(code) { return this.rooms.delete(String(code).toUpperCase()); }
  getRoom(code) { return this.snapshot(this.requireRoom(code)); }
  requireRoom(code) {
    const room = this.rooms.get(String(code ?? "").toUpperCase());
    if (!room) throw new Error("Room not found");
    return room;
  }
  snapshot(room) { return clone(room); }
}
export const jungleLudoRooms = new JungleLudoRooms();
