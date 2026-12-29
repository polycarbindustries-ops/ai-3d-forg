import { createGame, rollSeededDice, moveToken } from "./gameEngine.js";
import { BOARD_CONFIG } from "./boardConfig.js";
import { getHudState } from "./sceneConfig.js";
import { createJungleScene } from "./jungleScene3D.js";

const byId = id => document.getElementById(id);
const sceneContainer = byId("jungleScene");
const turnPlayer = byId("turnPlayer");
const turnHint = byId("turnHint");
const rollButton = byId("rollDice");
const diceFace = byId("diceFace");
const gameMessage = byId("gameMessage");
const selectionCard = byId("selectionCard");
const pawnChoices = byId("pawnChoices");
const sceneLoading = byId("sceneLoading");
const colors = { amber: "#e5a52f", jade: "#2fbd78", azure: "#398be8", crimson: "#e65a4e" };
let game = createGame({ seed: 20261229 });
let pending = null;
let muted = false;
let audioContext = null;
let scene = null;
let sceneReady = false;

function playTone(frequency, duration, type = "sine", volume = 0.05) {
  if (muted) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext ??= new AudioContextClass();
    if (audioContext.state === "suspended") audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  } catch (error) { console.warn("Procedural audio unavailable:", error.message); }
}
function playDrum() { playTone(82, 0.22, "triangle", 0.11); playTone(46, 0.16, "sine", 0.055); }
function playClick() { playTone(620, 0.055, "square", 0.025); }

function renderHud(message) {
  const hud = getHudState(game, pending?.legalMoves ?? []);
  turnPlayer.textContent = hud.currentPlayerLabel;
  turnPlayer.style.color = colors[hud.currentPlayerId] ?? "#e7bd5b";
  turnHint.textContent = hud.status === "won" ? "Crown claimed!" : pending ? "Choose a highlighted pawn" : "Roll the dice to move";
  rollButton.disabled = !hud.canRoll;
  selectionCard.classList.toggle("hidden", !pending || pending.legalMoves.length < 2);
  pawnChoices.replaceChildren();
  if (pending?.legalMoves.length > 1) {
    pending.legalMoves.forEach(tokenId => {
      const button = document.createElement("button");
      button.type = "button"; button.textContent = tokenId.replace("-", " · Pawn ");
      button.addEventListener("click", () => choosePawn(tokenId));
      pawnChoices.append(button);
    });
  }
  if (game.status === "won") {
    gameMessage.textContent = `${BOARD_CONFIG.players[game.turnIndex]?.label ?? game.winner} has claimed the Crown Cave!`;
  } else if (message) gameMessage.textContent = message;
  if (sceneReady) scene?.updateGame(game);
}

function moveCurrentPawn(tokenId) {
  if (!pending) return;
  const { face, rolledState, originalState } = pending;
  const result = moveToken(originalState, tokenId, face);
  result.state.rngState = rolledState.rngState;
  game = result.state;
  pending = null;
  playClick();
  const moveEvent = result.events.find(event => event.type === "move");
  if (moveEvent) {
    const player = BOARD_CONFIG.players.find(item => item.id === moveEvent.playerId);
    const token = game.players.find(item => item.id === player.id).tokens.find(item => item.id === tokenId);
    const end = token.progress <= 51
      ? BOARD_CONFIG.getTileCoordinate(BOARD_CONFIG.getGlobalTileIndex(player.id, token.progress))
      : BOARD_CONFIG.homeStretches[player.home][Math.min(5, token.progress - 52)];
    if (end) scene?.animatePawn(tokenId, { x: (end.x - 6.5) * 0.56, y: 0.34, z: (end.y - 6.5) * 0.56 });
  }
  result.events.filter(item => item.type === "capture").forEach(item => scene?.animateCapture(item.capturedTokenId));
  const event = result.events.find(item => item.type.startsWith("power-") || item.type === "capture" || item.type === "finish");
  const notice = event?.type === "power-boost" ? "Power Tile: +3 steps!" :
    event?.type === "power-swap" ? "Swap Power Tile activated!" :
    event?.type === "capture" ? "A gentle leaf-burst sent an opponent pawn back to base." :
    event?.type === "finish" ? "Pawn reached the Crown path!" :
    result.state.status === "won" ? "Victory!" : "Pawn moved.";
  renderHud(notice);
}

function choosePawn(tokenId) {
  if (!pending || !pending.legalMoves.includes(tokenId)) return;
  scene?.selectPawn(tokenId);
  moveCurrentPawn(tokenId);
}

rollButton.addEventListener("click", () => {
  if (game.status !== "playing" || pending) return;
  playDrum();
  const rolled = rollSeededDice(game);
  const face = rolled.face;
  diceFace.textContent = String(face);
  if (rolled.lastMove?.type === "three-sixes-forfeit" || rolled.state.lastMove?.type === "three-sixes-forfeit") {
    game = rolled.state; renderHud("Three sixes in a row — turn forfeited."); return;
  }
  if (!rolled.legalMoves.length) {
    game = rolled.state;
    game.turnIndex = (game.turnIndex + 1) % BOARD_CONFIG.players.length;
    game.turnNumber += 1; game.consecutiveSixes = 0;
    renderHud("No legal move. Next player's turn."); return;
  }
  pending = { face, rolledState: rolled.state, originalState: game, legalMoves: rolled.legalMoves };
  if (rolled.legalMoves.length === 1) moveCurrentPawn(rolled.legalMoves[0]);
  else renderHud("Choose one of the available pawns.");
});

byId("muteButton").addEventListener("click", event => {
  muted = !muted;
  event.currentTarget.textContent = muted ? "Sound: Off" : "Sound: On";
  event.currentTarget.setAttribute("aria-pressed", String(muted));
  if (!muted) playClick();
});
byId("resetButton").addEventListener("click", () => {
  game = createGame({ seed: (Date.now() >>> 0) || 1 }); pending = null; diceFace.textContent = "—";
  renderHud("A fresh jungle match is ready.");
});

try {
  scene = createJungleScene(sceneContainer, {
    onAssetFallback: kind => console.info("Using safe geometric fallback for", kind),
    onPawnSelect: tokenId => { if (pending?.legalMoves.includes(tokenId)) choosePawn(tokenId); }
  });
  scene.ready.then(() => {
    sceneReady = true;
    sceneLoading.classList.add("hidden");
    scene.updateGame(game);
    renderHud("Board ready. Roll the dice to begin.");
  }).catch(error => { sceneLoading.textContent = "3D board could not finish loading: " + error.message; });
} catch (error) {
  sceneLoading.textContent = "3D preview unavailable on this device. Try a browser with WebGL enabled.";
  gameMessage.textContent = error.message;
}
renderHud();
window.addEventListener("pagehide", () => { scene?.dispose(); audioContext?.close?.(); }, { once: true });
