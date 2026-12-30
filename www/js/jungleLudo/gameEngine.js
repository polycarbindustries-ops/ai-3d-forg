import { BOARD_CONFIG, POWER_TILE_RULES, TURN_RULES, CAPTURE_EVENT_RULES, getPowerTile, isSafeTile } from "./boardConfig.js";

export const TOKENS_PER_PLAYER = 4;
export const HOME_ENTRY_PROGRESS = 52;
export const FINISH_PROGRESS = 57;
export const MAX_CONSECUTIVE_SIXES = TURN_RULES.maxConsecutiveSixes;

const clone = value => structuredClone(value);
const playerById = id => BOARD_CONFIG.players.find(player => player.id === id);

export function createGame({ seed = 1, botPlayers = [] } = {}) {
  const normalizedSeed = Number.isInteger(seed) ? (seed >>> 0) || 1 : 1;
  return {
    status: "playing",
    turnIndex: 0,
    consecutiveSixes: 0,
    turnNumber: 1,
    rngState: normalizedSeed,
    botPlayers: [...new Set(botPlayers)].filter(id => playerById(id)),
    players: BOARD_CONFIG.players.map(player => ({
      id: player.id,
      tokens: Array.from({ length: TOKENS_PER_PLAYER }, (_, tokenIndex) => ({
        id: `${player.id}-${tokenIndex + 1}`,
        progress: -1,
        finished: false
      }))
    })),
    winner: null,
    lastMove: null
  };
}

export function nextRandom(state) {
  const next = clone(state);
  let value = next.rngState >>> 0;
  value = (1664525 * value + 1013904223) >>> 0;
  next.rngState = value;
  return { state: next, value };
}

export function rollDice(state, face) {
  if (state.status !== "playing") throw new Error("Game is not active");
  if (!Number.isInteger(face) || face < 1 || face > 6) throw new RangeError("Dice face must be an integer from 1 to 6");
  const next = clone(state);
  const player = BOARD_CONFIG.players[next.turnIndex];
  const sixes = face === 6 ? next.consecutiveSixes + 1 : 0;
  if (sixes >= MAX_CONSECUTIVE_SIXES) {
    next.consecutiveSixes = 0;
    next.lastMove = { type: "three-sixes-forfeit", playerId: player.id, face };
    advanceTurn(next);
    return { state: next, face, legalMoves: [] };
  }
  next.consecutiveSixes = sixes;
  const current = next.players.find(item => item.id === player.id);
  const legalMoves = current.tokens.filter(token => {
    if (token.finished) return false;
    if (token.progress === -1) return face === 6;
    return token.progress + face <= FINISH_PROGRESS;
  }).map(token => token.id);
  return { state: next, face, legalMoves };
}

export function rollSeededDice(state) {
  const random = nextRandom(state);
  const face = (random.value % 6) + 1;
  const result = rollDice(random.state, face);
  return { ...result, state: { ...result.state, rngState: random.state.rngState } };
}

function tokenGlobalIndex(playerId, token) {
  if (token.progress < 0 || token.progress > 51) return null;
  return BOARD_CONFIG.getGlobalTileIndex(playerId, token.progress);
}

function advanceTurn(state) {
  state.turnIndex = (state.turnIndex + 1) % BOARD_CONFIG.players.length;
  state.turnNumber += 1;
  state.consecutiveSixes = 0;
}

function chooseSwapTarget(state, movingPlayerId) {
  const opponents = state.players
    .filter(player => player.id !== movingPlayerId)
    .flatMap(player => player.tokens
      .filter(token => !token.finished && token.progress >= 0 && token.progress <= 51)
      .map(token => ({ playerId: player.id, tokenId: token.id, token })));
  return opponents.sort((a, b) => b.token.progress - a.token.progress || a.tokenId.localeCompare(b.tokenId))[0] ?? null;
}

export function moveToken(state, tokenId, face) {
  const rolled = rollDice(state, face);
  if (rolled.legalMoves.length === 0 || !rolled.legalMoves.includes(tokenId)) {
    return { state: rolled.state, events: [], moved: false };
  }
  const next = rolled.state;
  const player = BOARD_CONFIG.players[next.turnIndex];
  const owner = next.players.find(item => item.id === player.id);
  const token = owner.tokens.find(item => item.id === tokenId);
  token.progress = token.progress === -1 ? 0 : token.progress + face;
  const events = [{ type: "move", playerId: player.id, tokenId, progress: token.progress }];
  let extraTurn = face === 6 && TURN_RULES.extraTurnOnSix;

  if (token.progress === FINISH_PROGRESS) {
    token.finished = true;
    events.push({ type: "finish", playerId: player.id, tokenId });
    if (owner.tokens.every(item => item.finished)) {
      next.status = "won";
      next.winner = player.id;
      next.lastMove = { type: "win", playerId: player.id, tokenId };
      return { state: next, events: [...events, { type: "win", playerId: player.id }], moved: true };
    }
  } else {
    const landingIndex = tokenGlobalIndex(player.id, token);
    if (landingIndex !== null) {
      if (!isSafeTile(landingIndex)) {
        for (const opponent of next.players) {
          if (opponent.id === player.id) continue;
          for (const otherToken of opponent.tokens) {
            if (!otherToken.finished && tokenGlobalIndex(opponent.id, otherToken) === landingIndex) {
              otherToken.progress = -1;
              events.push({ type: "capture", playerId: player.id, tokenId, capturedPlayerId: opponent.id, capturedTokenId: otherToken.id, vfx: CAPTURE_EVENT_RULES.vfx });
            }
          }
        }
      }
      const power = getPowerTile(landingIndex);
      if (power?.type === "boost" && token.progress + power.steps <= FINISH_PROGRESS) {
        token.progress += power.steps;
        events.push({ type: "power-boost", playerId: player.id, tokenId, steps: power.steps });
      } else if (power?.type === "swap") {
        const target = chooseSwapTarget(next, player.id);
        if (target) {
          const oldProgress = token.progress;
          token.progress = target.token.progress;
          target.token.progress = oldProgress;
          events.push({ type: "power-swap", playerId: player.id, tokenId, targetPlayerId: target.playerId, targetTokenId: target.tokenId });
        }
      }
    }
  }

  next.lastMove = { type: "move", playerId: player.id, tokenId, face, progress: token.progress };
  if (!extraTurn) advanceTurn(next);
  return { state: next, events, moved: true };
}

export function getLegalMoves(state, face) {
  return rollDice(state, face).legalMoves;
}

export function chooseBotMove(state, face) {
  const legal = getLegalMoves(state, face);
  if (!legal.length) return null;
  const player = BOARD_CONFIG.players[state.turnIndex];
  const tokens = state.players.find(item => item.id === player.id).tokens;
  const score = tokenId => {
    const token = tokens.find(item => item.id === tokenId);
    if (token.progress === -1) return 100;
    const nextProgress = token.progress + face;
    if (nextProgress === FINISH_PROGRESS) return 1000;
    const globalIndex = nextProgress <= 51 ? BOARD_CONFIG.getGlobalTileIndex(player.id, nextProgress) : null;
    let value = nextProgress * 2;
    if (globalIndex !== null && getPowerTile(globalIndex)?.type === "boost") value += 30;
    if (globalIndex !== null && !isSafeTile(globalIndex)) {
      const canCapture = state.players.some(opponent => opponent.id !== player.id && opponent.tokens.some(other => tokenGlobalIndex(opponent.id, other) === globalIndex));
      if (canCapture) value += 80;
    }
    return value;
  };
  return legal.slice().sort((a, b) => score(b) - score(a) || a.localeCompare(b))[0];
}

export function takeBotTurn(state, face) {
  const tokenId = chooseBotMove(state, face);
  if (!tokenId) {
    const rolled = rollDice(state, face);
    const next = rolled.state;
    if (next.lastMove?.type !== "three-sixes-forfeit") {
      const playerId = BOARD_CONFIG.players[state.turnIndex].id;
      advanceTurn(next);
      next.lastMove = { type: "no-legal-move", playerId, face };
    }
    return { state: next, events: [], moved: false };
  }
  return moveToken(state, tokenId, face);
}

export function getCurrentPlayer(state) {
  return BOARD_CONFIG.players[state.turnIndex] ?? null;
}
