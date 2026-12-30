import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createJungleAudioEngine, getJungleAudioEvent, JUNGLE_AUDIO_EVENT_NAMES } from "../../www/js/jungleLudo/audioEngine.js";
import manifest from "../../www/js/jungleLudo/audioManifest.json" with { type: "json" };

function fakeContext() {
  const calls = [];
  const node = () => ({ frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {}, start() { calls.push("start"); }, stop() { calls.push("stop"); } });
  return {
    calls, state: "running", currentTime: 0, sampleRate: 8000, destination: {},
    createOscillator() { calls.push("oscillator"); return node(); },
    createGain() { return node(); },
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; },
    createBufferSource() { calls.push("buffer"); return node(); },
    createBiquadFilter() { return { type: "", frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; },
    close() {}
  };
}

test("audio event map covers ambience, all four animal voices and gameplay cues", () => {
  for (const name of ["jungle-ambience", "lion-voice", "monkey-voice", "turtle-voice", "fox-voice", "snake-voice", "pawn-hop-stone", "pawn-hop-leaf", "dice-rattle", "tile-tap", "shield-hum", "power-boost", "power-swap", "capture-sparkle", "turn-start", "room-join", "room-leave", "bot-takeover", "crown-victory"]) {
    assert.ok(getJungleAudioEvent(name), name);
  }
  assert.equal(JUNGLE_AUDIO_EVENT_NAMES.length, 24);
});

test("dispatch is deterministic and synthesizes sound without external assets", () => {
  const ctx = fakeContext();
  const engine = createJungleAudioEngine({ contextFactory: () => ctx, getPreferences: () => ({}) });
  assert.equal(engine.dispatch("dice-rattle"), true);
  assert.ok(ctx.calls.includes("oscillator"));
  assert.ok(ctx.calls.includes("buffer"));
  assert.equal(engine.dispatch("not-an-event"), false);
  engine.dispose();
});

test("Mute All and SFX preferences suppress dispatch", () => {
  const ctx = fakeContext();
  let preferences = { muteAll: true, sfxMuted: false };
  const engine = createJungleAudioEngine({ contextFactory: () => ctx, getPreferences: () => preferences });
  assert.equal(engine.dispatch("turn-start"), false);
  preferences = { muteAll: false, sfxMuted: true };
  assert.equal(engine.dispatch("turn-start"), false);
  assert.deepEqual(ctx.calls, []);
  engine.dispose();
});

test("ambience starts, respects Mute All and can be stopped safely", () => {
  const ctx = fakeContext();
  let preferences = { muteAll: false };
  const engine = createJungleAudioEngine({ contextFactory: () => ctx, getPreferences: () => preferences });
  assert.equal(engine.setAmbience(true), true);
  assert.equal(engine.isAmbienceEnabled, true);
  preferences = { muteAll: true };
  engine.syncPreferences();
  assert.equal(engine.isAmbienceEnabled, false);
  engine.stopAmbience();
  engine.dispose();
});

test("manifest explicitly records procedural provenance and zero bundled audio", () => {
  assert.equal(manifest.zeroSpend, true);
  assert.equal(manifest.mobileBudget.bundledAudioBytes, 0);
  assert.equal(manifest.mobileBudget.externalDownloads, 0);
  assert.ok(manifest.events.every(event => event.externalAsset === false && event.source.includes("procedural")));
});

test("audio controls and storage fallbacks remain wired", async () => {
  const html = await readFile(new URL("../../jungle-ludo/index.html", import.meta.url), "utf8");
  const script = await readFile(new URL("../../www/js/jungleLudo/playable.js", import.meta.url), "utf8");
  for (const id of ["muteAllButton", "muteButton", "ambienceButton"]) assert.ok(html.includes(`id="${id}"`));
  assert.match(script, /readAudioPreferences\(\)/);
  assert.match(script, /writeAudioPreferences\(audioPreferences\)/);
  assert.match(script, /audioEngine\.setAmbience/);
});
