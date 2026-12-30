import test from "node:test";
import assert from "node:assert/strict";
import {
  transitionWebGLContext, createCleanupRegistry, formatLastAction,
  getRematchTransition, getConnectionStatus, getSceneInitializationErrorMessage
} from "../../www/js/jungleLudo/junglePerfUx.js";

test("WebGL context loss pauses and restoration resumes without reviving disposed scenes", () => {
  let state = transitionWebGLContext(undefined, "lost");
  assert.deepEqual(state, { lost: true, disposed: false });
  state = transitionWebGLContext(state, "restored");
  assert.deepEqual(state, { lost: false, disposed: false });
  state = transitionWebGLContext(state, "dispose");
  assert.deepEqual(state, { lost: true, disposed: true });
  assert.deepEqual(transitionWebGLContext(state, "restored"), state);
});

test("cleanup registry releases resources once in reverse registration order", () => {
  const calls = [];
  const registry = createCleanupRegistry();
  registry.add(() => calls.push("listener"));
  registry.add(() => calls.push("timer"));
  assert.equal(registry.size, 2);
  registry.dispose(); registry.dispose();
  assert.deepEqual(calls, ["timer", "listener"]);
  assert.equal(registry.disposed, true);
  registry.add(() => calls.push("late"));
  assert.deepEqual(calls, ["timer", "listener", "late"]);
});

test("last-action ticker formats rolls, power tiles, captures and bot takeovers", () => {
  assert.equal(formatLastAction({ type: "roll", actor: "Lion", face: 6 }), "Lion rolled 6");
  assert.equal(formatLastAction({ type: "power-boost", actor: "Lion", face: 4 }), "Lion rolled 4 • +3 Power Tile!");
  assert.equal(formatLastAction({ type: "power-swap", actor: "Fox" }), "Fox activated Swap Power Tile!");
  assert.equal(formatLastAction({ type: "capture", actor: "Fox", target: "Monkey" }), "Fox captured Monkey!");
  assert.equal(formatLastAction({ type: "bot-takeover", bot: "Jungle Bot" }), "Jungle Bot took over");
});

test("rematch resets local and bot matches but returns online players to lobby", () => {
  assert.deepEqual(getRematchTransition("local"), { action: "reset-match", mode: "local", resetBoard: true });
  assert.deepEqual(getRematchTransition("bots"), { action: "reset-match", mode: "bots", resetBoard: true });
  assert.deepEqual(getRematchTransition("online"), { action: "return-to-lobby", mode: "online", resetBoard: false });
});

test("online connection status distinguishes live, waking and offline", () => {
  assert.deepEqual(getConnectionStatus("in_match"), { state: "live", label: "Live" });
  assert.deepEqual(getConnectionStatus("connecting"), { state: "waking", label: "Waking server…" });
  assert.deepEqual(getConnectionStatus("error"), { state: "offline", label: "Offline" });
});

test("scene initialization distinguishes JavaScript runtime errors from WebGL failures", () => {
  assert.equal(getSceneInitializationErrorMessage(new ReferenceError("cleanupRegistry is not defined")), "Jungle board initialization failed: cleanupRegistry is not defined");
  assert.match(getSceneInitializationErrorMessage(new Error("Error creating WebGL context.")), /WebGL context/);
});
