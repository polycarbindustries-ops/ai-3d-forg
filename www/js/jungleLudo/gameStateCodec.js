import { BOARD_CONFIG } from "./boardConfig.js";

export const GAME_STATE_SCHEMA_VERSION = 1;

function assertOnlyKeys(value, allowed, label) {
  if (Object.keys(value).some(key => !allowed.includes(key))) {
    throw new TypeError(`${label} contains unsupported fields`);
  }
}

function assertGameState(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw new TypeError("Game state must be an object");
  }
  assertOnlyKeys(state, ["status", "turnIndex", "consecutiveSixes", "turnNumber", "rngState", "botPlayers", "players", "winner", "lastMove"], "Game state");
  if (!["playing", "won"].includes(state.status)) throw new TypeError("Game state status is invalid");
  if (!Number.isInteger(state.turnIndex) || state.turnIndex < 0 || state.turnIndex >= BOARD_CONFIG.players.length) {
    throw new TypeError("Game state turnIndex is invalid");
  }
  if (!Number.isInteger(state.consecutiveSixes) || state.consecutiveSixes < 0 || state.consecutiveSixes > 2) {
    throw new TypeError("Game state consecutiveSixes is invalid");
  }
  if (!Number.isInteger(state.turnNumber) || state.turnNumber < 1) throw new TypeError("Game state turnNumber is invalid");
  if (!Number.isInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff) {
    throw new TypeError("Game state rngState is invalid");
  }
  if (!Array.isArray(state.botPlayers) || state.botPlayers.some(id => !BOARD_CONFIG.players.some(player => player.id === id)) ||
      new Set(state.botPlayers).size !== state.botPlayers.length) {
    throw new TypeError("Game state botPlayers is invalid");
  }
  if (!Array.isArray(state.players) || state.players.length !== BOARD_CONFIG.players.length) {
    throw new TypeError("Game state players are invalid");
  }
  state.players.forEach((player, index) => {
    const expected = BOARD_CONFIG.players[index];
    if (!player || player.id !== expected.id || !Array.isArray(player.tokens) || player.tokens.length !== 4) {
      throw new TypeError("Game state player/token layout is invalid");
    }
    assertOnlyKeys(player, ["id", "tokens"], "Game state player");
    player.tokens.forEach((token, tokenIndex) => {
      if (!token || token.id !== `${expected.id}-${tokenIndex + 1}` ||
          !Number.isInteger(token.progress) || token.progress < -1 || token.progress > 57 ||
          typeof token.finished !== "boolean" || token.finished !== (token.progress === 57)) {
        throw new TypeError("Game state token is invalid");
      }
      assertOnlyKeys(token, ["id", "progress", "finished"], "Game state token");
    });
  });
  if (state.status === "won") {
    if (!BOARD_CONFIG.players.some(player => player.id === state.winner) ||
        !state.players.find(player => player.id === state.winner).tokens.every(token => token.finished)) {
      throw new TypeError("Won game state must identify a player with all tokens finished");
    }
  } else if (state.winner !== null) {
    throw new TypeError("Playing game state cannot have a winner");
  }
  if (state.lastMove !== null && (typeof state.lastMove !== "object" || Array.isArray(state.lastMove))) {
    throw new TypeError("Game state lastMove is invalid");
  }
  if (state.lastMove) {
    assertOnlyKeys(state.lastMove, ["type", "playerId", "tokenId", "face", "progress", "targetPlayerId", "targetTokenId", "capturedPlayerId", "capturedTokenId", "vfx"], "Game state lastMove");
  }
}

export function serializeGameState(state) {
  assertGameState(state);
  return JSON.stringify({ schemaVersion: GAME_STATE_SCHEMA_VERSION, game: state });
}

export function deserializeGameState(serialized) {
  if (typeof serialized !== "string") throw new TypeError("Serialized game state must be a string");
  let envelope;
  try { envelope = JSON.parse(serialized); }
  catch { throw new TypeError("Serialized game state is not valid JSON"); }
  if (!envelope || envelope.schemaVersion !== GAME_STATE_SCHEMA_VERSION) {
    throw new TypeError("Unsupported game state schema version");
  }
  assertGameState(envelope.game);
  return structuredClone(envelope.game);
}
