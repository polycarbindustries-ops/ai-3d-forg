import { createGame, rollSeededDice, moveToken, chooseBotMove } from "./gameEngine.js";
import { BOARD_CONFIG, isSafeTile } from "./boardConfig.js";
import { getHudState } from "./sceneConfig.js";
import { createJungleScene } from "./jungleScene3D.js";
import { createJungleOnlineClient, sanitizeRoomCode } from "./jungleOnlineClient.js";
import { createJungleInviteLink, parseJungleInviteRoomCode } from "./junglePolish.js";
import { formatLastAction, getRematchTransition, getConnectionStatus } from "./junglePerfUx.js";
import { readAudioPreferences, writeAudioPreferences } from "./audioPreferences.js";
import { createJungleAudioEngine } from "./audioEngine.js";
import { getSceneInitializationErrorMessage } from "./junglePerfUx.js";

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
let mode = "local";
let game = createGame({ seed: 20261229 });
let pending = null;
let audioPreferences = readAudioPreferences();
let muted = audioPreferences.sfxMuted;
let muteAll = audioPreferences.muteAll;
let botTimer = null;
const audioEngine = createJungleAudioEngine({ getPreferences: () => audioPreferences });
let scene = null;
let onlineClient = null;
let onlineState = null;
const onlineLobby = byId("onlineLobby");
const onlineFeedback = byId("onlineFeedback");
const onlineSeatList = byId("onlineSeatList");
const onlineCodeWrap = byId("onlineCodeWrap");
const onlineRoomCode = byId("onlineRoomCode");
const retryOnlineButton = byId("retryOnline");
const startOnlineButton = byId("startOnlineMatch");
const leaveOnlineButton = byId("leaveOnlineRoom");
const resetButton = byId("resetButton");
const modePill = byId("modePill");
let sceneReady = false;
const victoryOverlay = byId("victoryOverlay");
const lastAction = byId("lastAction");
function setLastAction(action) { if (lastAction) lastAction.textContent = typeof action === "string" ? action : formatLastAction(action); }
function persistAudioPreferences() { writeAudioPreferences(audioPreferences); }
function syncAudioControls() {
  const sfxButton = byId("muteButton");
  const ambienceButton = byId("ambienceButton");
  const muteAllButton = byId("muteAllButton");
  audioEngine.syncPreferences();
  if (muteAllButton) {
    muteAllButton.textContent = muteAll ? "Mute All: On" : "Mute All: Off";
    muteAllButton.setAttribute("aria-pressed", String(muteAll));
  }
  if (sfxButton) {
    sfxButton.textContent = muted ? "SFX: Off" : "SFX: On";
    sfxButton.setAttribute("aria-pressed", String(muted));
  }
  if (ambienceButton) {
    ambienceButton.textContent = audioPreferences.ambienceEnabled ? "Ambience: On" : "Ambience: Off";
    ambienceButton.setAttribute("aria-pressed", String(audioPreferences.ambienceEnabled));
  }
}

function playSound(name) { audioEngine.dispatch(name); }
function setAmbience(enabled) {
  audioPreferences = { ...audioPreferences, ambienceEnabled: Boolean(enabled) };
  persistAudioPreferences();
  audioEngine.setAmbience(audioPreferences.ambienceEnabled);
  syncAudioControls();
}
function playClick() { playSound("tile-tap"); }

function renderHud(message) {
  const hud = getHudState(game, pending?.legalMoves ?? []);
  const current = BOARD_CONFIG.players[game.turnIndex];
  const seat = mode === "online" ? onlineState?.room?.players?.[current?.id] : null;
  const isBot = mode === "online" ? Boolean(seat?.isBot) : game.botPlayers.includes(current?.id);
  const isMyTurn = mode !== "online" || current?.id === onlineState?.playerId;
  const playerLabels = { amber: "You · Lion", jade: "Jade Bot · Serpent", azure: "Azure Bot · Monkey", crimson: "Crimson Bot · Turtle" };
  turnPlayer.textContent = mode === "online" ? (seat?.displayName || current?.label || "Waiting") : mode === "bots" ? (playerLabels[current?.id] ?? hud.currentPlayerLabel) : hud.currentPlayerLabel;
  turnPlayer.style.color = "#ffe08a";
  turnPlayer.dataset.player = hud.currentPlayerId || "unknown";
  turnHint.textContent = hud.status === "won" ? "Crown claimed!" : pending ? "Choose a highlighted pawn" : mode === "online" && !isMyTurn ? (isBot ? "Jungle bot is taking this turn…" : "Waiting for the other explorer…") : isBot ? "Jungle bot is thinking…" : "Roll the dice to move";
  rollButton.disabled = mode === "online" ? (!onlineClient?.canRoll() || Boolean(onlineState?.awaitingServer)) : !hud.canRoll || isBot;
  resetButton.classList.toggle("hidden", mode === "online");
  const progress = byId("turnProgress");
  progress.max = Math.max(4, game.turnNumber + 3); progress.value = Math.min(progress.max, game.turnNumber - 1);
  byId("turnProgressLabel").textContent = `Turn ${game.turnNumber} · ${current?.label ?? "Complete"}`;
  const showChoices = Boolean(pending?.legalMoves.length) && (mode === "online" || pending.legalMoves.length > 1);
  selectionCard.classList.toggle("hidden", !showChoices); pawnChoices.replaceChildren();
  if (showChoices) pending.legalMoves.forEach(tokenId => {
    const button = document.createElement("button");
    button.type = "button"; button.textContent = tokenId.replace("-", " · Pawn ");
    button.setAttribute("aria-label", `Select ${tokenId.replace("-", " pawn ")} `);
    button.setAttribute("aria-keyshortcuts", "Enter Space");
    button.disabled = mode === "online" && (onlineState?.awaitingServer || !onlineClient?.canMove(tokenId));
    button.addEventListener("click", () => choosePawn(tokenId)); pawnChoices.append(button);
  });
  if (game.status === "won") {
    gameMessage.textContent = `${BOARD_CONFIG.players[game.turnIndex]?.label ?? game.winner} has claimed the Crown Cave!`;
    victoryOverlay?.classList.remove("hidden");
    byId("victoryTitle").textContent = `${BOARD_CONFIG.players[game.turnIndex]?.label ?? game.winner} wins!`;
    byId("victoryMessage").textContent = "The Crown Cave belongs to the jungle champion.";
  } else {
    victoryOverlay?.classList.add("hidden");
    if (message) gameMessage.textContent = message;
  }
  if (sceneReady) scene?.updateGame(game, pending?.legalMoves ?? []);
  scheduleBotTurn();
}
function getOnlineName() { return byId("onlinePlayerName")?.value.trim().slice(0, 32) || "Jungle Explorer"; }
function showOnlineError(error) {
  const message = error?.message || "Online connection failed. Switch to a local mode if needed.";
  if (onlineFeedback) onlineFeedback.textContent = message;
  if (gameMessage) gameMessage.textContent = message;
}
function updateOnlineLobby(state) {
  if (!onlineLobby) return;
  onlineLobby.classList.toggle("hidden", mode !== "online");
  if (mode !== "online") return;
  const connection = getConnectionStatus(state.phase, Boolean(state.socket?.connected || state.connected));
  byId("onlineStatus").dataset.connection = connection.state;
  byId("onlineStatusLabel").textContent = connection.label;
  byId("onlineStatus").classList.toggle("is-connecting", connection.state === "waking");
  onlineFeedback.textContent = state.error || state.notice || "Create a room or enter a code to join.";
  retryOnlineButton.classList.toggle("hidden", state.phase !== "error");
  const hasRoom = Boolean(state.room && state.roomCode);
  onlineCodeWrap.classList.toggle("hidden", !hasRoom || state.playerId !== state.room.hostPlayerId);
  if (hasRoom) onlineRoomCode.textContent = state.roomCode;
  byId("onlineSeats").classList.toggle("hidden", !hasRoom); onlineSeatList.replaceChildren();
  if (hasRoom) BOARD_CONFIG.players.forEach(player => {
    const seat = state.room.players?.[player.id];
    const item = document.createElement("li");
    const name = document.createElement("span"); name.textContent = seat?.displayName || "Waiting for explorer…";
    if (!seat) name.className = "seat-empty";
    const meta = document.createElement("span"); meta.className = "seat-meta";
    const badge = (label, className = "seat-badge") => { const node = document.createElement("span"); node.className = className; node.textContent = label; meta.append(node); };
    if (player.id === state.room.hostPlayerId) badge("HOST", "seat-badge host");
    if (player.id === state.playerId) badge("YOU");
    if (seat?.isBot) badge("BOT");
    item.append(name, meta); onlineSeatList.append(item);
  });
  const hostWaiting = hasRoom && state.room.status === "waiting" && state.playerId === state.room.hostPlayerId;
  startOnlineButton.classList.toggle("hidden", !hostWaiting);
  startOnlineButton.disabled = !hostWaiting || state.awaitingServer;
  leaveOnlineButton.classList.toggle("hidden", !hasRoom);
  byId("createOnlineRoom").disabled = state.phase === "connecting" || state.awaitingServer || hasRoom;
  byId("joinOnlineRoom").disabled = state.phase === "connecting" || state.awaitingServer || hasRoom;
  if (modePill) modePill.textContent = state.phase === "in_match" ? "ONLINE MATCH" : "ONLINE LOBBY";
}
function getMovePathPoints(playerId, fromProgress, toProgress) {
  const player=BOARD_CONFIG.players.find(item=>item.id===playerId); if(!player||!Number.isInteger(toProgress)||toProgress<0)return [];
  const points=[],start=Math.max(0,Number.isInteger(fromProgress)?fromProgress:0);
  for(let progress=start+1;progress<toProgress;progress++){const point=progress<=51?BOARD_CONFIG.getTileCoordinate(BOARD_CONFIG.getGlobalTileIndex(playerId,progress)):BOARD_CONFIG.homeStretches[player.home][Math.min(5,progress-52)];if(point)points.push({x:(point.x-6.5)*.56,y:.34,z:(point.y-6.5)*.56});}
  return points;
}
function animateOnlineSnapshot(previousGame, nextGame, face) {
  if (!previousGame || !nextGame || !sceneReady) return "";
  let changed = 0, captured = false, boosted = false;
  for (const player of nextGame.players) {
    const oldPlayer = previousGame.players.find(item => item.id === player.id);
    for (const token of player.tokens) {
      const oldToken = oldPlayer?.tokens.find(item => item.id === token.id);
      if (!oldToken || oldToken.progress === token.progress) continue;
      changed += 1;
      if (oldToken.progress >= 0 && token.progress === -1) { captured = true; scene?.animateCapture(token.id); continue; }
      const cfg = BOARD_CONFIG.players.find(item => item.id === player.id);
      const point = token.progress <= 51 ? BOARD_CONFIG.getTileCoordinate(BOARD_CONFIG.getGlobalTileIndex(player.id, token.progress)) : BOARD_CONFIG.homeStretches[cfg.home][Math.min(5, token.progress - 52)];
      if (point) scene?.animatePawn(token.id, { x: (point.x - 6.5) * 0.56, y: 0.34, z: (point.y - 6.5) * 0.56 }, getMovePathPoints(player.id, oldToken.progress, token.progress));
      if (oldToken.progress >= 0 && face && token.progress - oldToken.progress > face) boosted = true;
    }
  }
  if (captured) { scene?.pulseCamera("capture"); playSound("capture-sparkle"); return "A jungle capture! An opponent pawn returned safely home."; }
  if (changed > 1) { scene?.pulseCamera("power"); playSound("power-swap"); return "Swap Power Tile activated!"; }
  if (boosted) { scene?.pulseCamera("power"); playSound("power-boost"); return "Power Tile: +3 steps!"; }
  if (changed) playSound("pawn-hop-leaf");
  return "";
}
function applyOnlineState(state) {
  const previousRoom = onlineState?.room;
  onlineState = state; updateOnlineLobby(state);
  if (state.room?.game) {
    if (previousRoom?.status !== "in_match" && state.room.status === "in_match") playSound("room-join");
    if (state.notice?.toLowerCase?.().includes("bot")) playSound("bot-takeover");
    const notice = animateOnlineSnapshot(previousRoom?.game, state.room.game, state.diceFace || state.room.pendingRoll?.face);
    game = state.room.game;
    pending = state.room.pendingRoll ? { face: state.room.pendingRoll.face, legalMoves: [...state.room.pendingRoll.legalMoves] } : null;
    if (state.room.pendingRoll?.face) diceFace.textContent = String(state.room.pendingRoll.face);
    else if (state.diceFace) diceFace.textContent = String(state.diceFace);
    const actionText = notice || state.notice || state.error || "Live room synchronized with the Jungle server.";
    if (actionText.toLowerCase().includes("bot")) setLastAction({ type: "bot-takeover", bot: "Jungle Bot" });
    else if (notice) setLastAction(notice);
    renderHud(actionText);
  } else if (state.phase === "error") renderHud(state.error || "Jungle server unavailable. Local modes remain available.");
}
function openOnlineMode() {
  onlineClient?.teardown();
  onlineClient = createJungleOnlineClient({ onChange: applyOnlineState });
  onlineState = onlineClient.getState(); pending = null;
  updateOnlineLobby(onlineState);
  renderHud("Create a room or join with a room code. Your local modes remain available.");
}
function closeOnlineMode() { onlineClient?.teardown(); onlineClient = null; onlineState = null; pending = null; }
function leaveOnlineMode() {
  playSound("room-leave"); onlineClient?.leaveRoom(); onlineClient = null; onlineState = null;
  mode = "local"; byId("gameMode").value = "local";
  game = createGame({ seed: (Date.now() >>> 0) || 1 }); pending = null; diceFace.textContent = "—";
  if (modePill) modePill.textContent = "LOCAL MATCH";
  updateOnlineLobby({ phase: "left" });
  renderHud("You left the online room. Local Pass & Play is ready.");
}

function moveCurrentPawn(tokenId) {
  if (!pending) return;
  if (mode === "online") { onlineClient?.moveToken(tokenId).catch(showOnlineError); return; }
  const { face, rolledState, originalState } = pending;
  const previousToken = originalState.players.flatMap(item => item.tokens).find(item => item.id === tokenId);
  const result = moveToken(originalState, tokenId, face);
  result.state.rngState = rolledState.rngState;
  game = result.state;
  pending = null;
  playClick();
  const moveEvent = result.events.find(event => event.type === "move");
  if (moveEvent) {
    playSound("pawn-hop-stone");
    const globalTile = BOARD_CONFIG.getGlobalTileIndex(moveEvent.playerId, moveEvent.progress);
    if (globalTile !== null && isSafeTile(globalTile)) playSound("shield-hum");
  }
  if (moveEvent) {
    const player = BOARD_CONFIG.players.find(item => item.id === moveEvent.playerId);
    const token = game.players.find(item => item.id === player.id).tokens.find(item => item.id === tokenId);
    const end = token.progress <= 51
      ? BOARD_CONFIG.getTileCoordinate(BOARD_CONFIG.getGlobalTileIndex(player.id, token.progress))
      : BOARD_CONFIG.homeStretches[player.home][Math.min(5, token.progress - 52)];
    if (end) scene?.animatePawn(tokenId, { x: (end.x - 6.5) * 0.56, y: 0.34, z: (end.y - 6.5) * 0.56 }, getMovePathPoints(player.id, previousToken?.progress ?? -1, token.progress));
  }
  result.events.filter(item => item.type === "capture").forEach(item => { const attacker=BOARD_CONFIG.players.find(p=>p.id===item.playerId),target=BOARD_CONFIG.players.find(p=>p.id===item.capturedPlayerId); const attackerTokenId=item.tokenId; scene?.animateCapture(item.capturedTokenId,attacker?.species??"lion",attackerTokenId); playSound(`capture-${attacker?.species??"lion"}`); playSound("capture-impact"); setLastAction(`${attacker?.label??"Animal"} ${attacker?.species==="lion"?"pounced on":attacker?.species==="turtle"?"bumped":attacker?.species==="monkey"?"vaulted past":"swiftly tagged"} ${target?.label??"opponent"}!`); });
  if (result.events.some(item => item.type === "power-boost")) { scene?.pulseCamera("power"); playSound("power-boost"); }
  if (result.events.some(item => item.type === "power-swap")) { scene?.pulseCamera("power"); playSound("power-swap"); }
  if (result.events.some(item => item.type === "capture")) { scene?.pulseCamera("capture"); playSound("capture-sparkle"); }
  if (result.events.some(item => item.type === "win")) playSound("crown-victory");
  const event = result.events.find(item => item.type.startsWith("power-") || item.type === "capture" || item.type === "finish");
  const actorId = moveEvent?.playerId || event?.playerId;
  const actor = BOARD_CONFIG.players.find(item => item.id === actorId)?.label || "Player";
  const notice = event?.type === "power-boost" ? "Power Tile: +3 steps!" :
    event?.type === "power-swap" ? "Swap Power Tile activated!" :
    event?.type === "capture" ? "A gentle leaf-burst sent an opponent pawn back to base." :
    event?.type === "finish" ? "Pawn reached the Crown path!" :
    result.state.status === "won" ? "Victory!" : "Pawn moved.";
  renderHud(notice);
  if (event?.type === "power-boost") setLastAction({ type: "power-boost", actor, face });
  else if (event?.type === "power-swap") setLastAction({ type: "power-swap", actor });
  else if (event?.type === "capture") setLastAction({ type: "capture", actor, target: "opponent pawn" });
  else setLastAction(result.state.status === "won" ? `${actor} claimed the Crown Cave!` : `${actor} moved a pawn`);
}

function choosePawn(tokenId) {
  if (!pending || !pending.legalMoves.includes(tokenId)) return;
  scene?.selectPawn(tokenId);
  moveCurrentPawn(tokenId);
}

function rollForCurrentPlayer(isBot = false) {
  if (mode === "online") { if (!onlineState?.awaitingServer) { playSound("dice-rattle"); onlineClient?.rollDice().catch(showOnlineError); } return; }
  if (game.status !== "playing" || pending) return;
  playSound("dice-rattle");
  playSound("turn-start");
  const voiceByPlayer = { amber: "lion-voice", jade: "snake-voice", azure: "monkey-voice", crimson: "turtle-voice" };
  playSound(voiceByPlayer[BOARD_CONFIG.players[game.turnIndex]?.id]);
  const rolled = rollSeededDice(game);
  const face = rolled.face;
  diceFace.textContent = String(face);
  setLastAction({ type: "roll", actor: BOARD_CONFIG.players[game.turnIndex]?.label, face });
  scene?.pulseCamera(face === 6 ? "six" : "dice");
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
  if (isBot) { const tokenId = chooseBotMove(game, face); if (tokenId) moveCurrentPawn(tokenId); else { game = rolled.state; pending = null; renderHud("Bot passed: no legal pawn."); } }
  else if (rolled.legalMoves.length === 1) moveCurrentPawn(rolled.legalMoves[0]);
  else renderHud("Choose one of the available pawns.");
}
function resetLocalMatch(nextMode = mode) {
  clearTimeout(botTimer);
  mode = nextMode;
  game = createGame({ seed: (Date.now() >>> 0) || 1, botPlayers: mode === "bots" ? ["jade", "azure", "crimson"] : [] });
  pending = null; diceFace.textContent = "—"; scene?.resetTransient?.(); scene?.resetView();
  if (modePill) modePill.textContent = mode === "bots" ? "JUNGLE BOTS" : "LOCAL MATCH";
  renderHud(mode === "bots" ? "You are the Lion. Three jungle bots join the match." : "A fresh four-player jungle match is ready.");
  setLastAction("Fresh match started");
  playSound("turn-start");
}
function returnOnlineToLobby() {
  onlineClient?.teardown(); onlineClient = null; onlineState = null; pending = null;
  game = createGame({ seed: (Date.now() >>> 0) || 1 }); diceFace.textContent = "—";
  scene?.resetTransient?.(); scene?.resetView();
  mode = "online"; byId("gameMode").value = "online";
  openOnlineMode();
  setLastAction("Online room closed • ready for a fresh room");
}
function handleRematch() {
  const transition = getRematchTransition(mode);
  if (transition.action === "return-to-lobby") { returnOnlineToLobby(); return; }
  resetLocalMatch(transition.mode);
}
function scheduleBotTurn() {
  clearTimeout(botTimer);
  if (mode !== "bots" || game.status !== "playing" || pending) return;
  const current = BOARD_CONFIG.players[game.turnIndex];
  if (game.botPlayers.includes(current?.id)) botTimer = window.setTimeout(() => rollForCurrentPlayer(true), 700);
}
rollButton.setAttribute("aria-label", "Roll dice");
rollButton.setAttribute("aria-keyshortcuts", "Enter Space");
rollButton.addEventListener("click", () => rollForCurrentPlayer(false));

byId("muteAllButton").addEventListener("click", () => {
  muteAll = !muteAll;
  audioPreferences = { ...audioPreferences, muteAll };
  persistAudioPreferences();
  audioEngine.setAmbience(audioPreferences.ambienceEnabled);
});
byId("muteButton").addEventListener("click", () => {
  muted = !muted;
  audioPreferences = { ...audioPreferences, sfxMuted: muted };
  persistAudioPreferences();
  syncAudioControls();
  if (!muted && !muteAll) playClick();
});
byId("ambienceButton").addEventListener("click", () => setAmbience(!audioPreferences.ambienceEnabled));
byId("resetViewButton").addEventListener("click", () => scene?.resetView());
byId("gameMode").addEventListener("change", event => {
  const nextMode = event.currentTarget.value;
  if (mode === "online" && nextMode !== "online") closeOnlineMode();
  scene?.resetTransient?.();
  mode = nextMode; clearTimeout(botTimer);
  if (mode === "online") { openOnlineMode(); return; }
  game = createGame({ seed: (Date.now() >>> 0) || 1, botPlayers: mode === "bots" ? ["jade", "azure", "crimson"] : [] });
  pending = null; diceFace.textContent = "—"; scene?.resetView();
  if (modePill) modePill.textContent = mode === "bots" ? "JUNGLE BOTS" : "LOCAL MATCH";
  updateOnlineLobby({ phase: "idle" });
  renderHud(mode === "bots" ? "You are the Lion. Three jungle bots join the match." : "Four-player local pass-and-play is ready."); playSound("turn-start");
});
byId("resetButton").addEventListener("click", () => {
  if (mode !== "online") resetLocalMatch(mode);
});
byId("rematchButton").addEventListener("click", handleRematch);


byId("createOnlineRoom").addEventListener("click", () => {
  if (!onlineClient) openOnlineMode();
  byId("createOnlineRoom").disabled = true;
  onlineClient.createRoom(getOnlineName()).catch(error => { showOnlineError(error); updateOnlineLobby(onlineClient.getState()); });
});
byId("joinOnlineRoom").addEventListener("click", () => {
  if (!onlineClient) openOnlineMode();
  const input = byId("onlineJoinCode"); input.value = sanitizeRoomCode(input.value);
  onlineClient.joinRoom(input.value, getOnlineName()).catch(error => { showOnlineError(error); updateOnlineLobby(onlineClient.getState()); });
});
byId("onlineJoinCode").addEventListener("input", event => { event.currentTarget.value = sanitizeRoomCode(event.currentTarget.value); });
byId("copyOnlineInvite").addEventListener("click", async () => {
  const code = onlineState?.roomCode;
  if (!code) return;
  try {
    const inviteUrl = createJungleInviteLink(code);
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(inviteUrl);
    else {
      const field = document.createElement("textarea"); field.value = inviteUrl;
      field.setAttribute("readonly", ""); field.style.position = "absolute"; field.style.left = "-9999px";
      document.body.append(field); field.select();
      if (!document.execCommand("copy")) throw new Error("Copy unavailable");
      field.remove();
    }
    byId("copyOnlineInvite").textContent = "Link Copied!";
    window.setTimeout(() => { byId("copyOnlineInvite").textContent = "Copy Invite Link"; }, 1800);
  } catch (error) {
    onlineFeedback.textContent = error?.message || "Invite link could not be copied on this device.";
  }
});
byId("copyOnlineCode").addEventListener("click", async () => {
  const code = onlineState?.roomCode; if (!code) return;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
    else { const field = document.createElement("textarea"); field.value = code; document.body.append(field); field.select(); if (!document.execCommand("copy")) throw new Error("Copy unavailable"); field.remove(); }
    byId("copyOnlineCode").textContent = "Copied!";
    window.setTimeout(() => { byId("copyOnlineCode").textContent = "Copy Code"; }, 1600);
  } catch { onlineFeedback.textContent = "Copy unavailable — press and hold the room code to copy it."; }
});
startOnlineButton.addEventListener("click", () => onlineClient?.startMatch().catch(showOnlineError));
leaveOnlineButton.addEventListener("click", leaveOnlineMode);
retryOnlineButton.addEventListener("click", () => {
  if (!onlineClient) openOnlineMode();
  onlineClient.retry().then(() => { onlineFeedback.textContent = "Connected. Create or join a room."; }).catch(showOnlineError);
});

const inviteRoomCode = parseJungleInviteRoomCode(window.location.search);
if (inviteRoomCode) {
  mode = "online";
  byId("gameMode").value = "online";
  byId("onlineJoinCode").value = inviteRoomCode;
  openOnlineMode();
  byId("joinOnlineRoom").classList.add("invite-highlight");
  onlineFeedback.textContent = "Invite detected. Confirm Join to enter room " + inviteRoomCode + ".";
}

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
  }).catch(error => {
    const message = getSceneInitializationErrorMessage(error);
    sceneLoading.textContent = message;
    gameMessage.textContent = message;
  });
} catch (error) {
  const message = getSceneInitializationErrorMessage(error);
  sceneLoading.textContent = message;
  gameMessage.textContent = message;
}
syncAudioControls();
audioEngine.setAmbience(audioPreferences.ambienceEnabled);
renderHud();
window.addEventListener("beforeunload", () => { onlineClient?.teardown(); clearTimeout(botTimer); audioEngine.dispose(); scene?.dispose(); }, { once: true });
window.addEventListener("pagehide", () => { onlineClient?.teardown(); clearTimeout(botTimer); audioEngine.dispose(); scene?.dispose(); }, { once: true });
