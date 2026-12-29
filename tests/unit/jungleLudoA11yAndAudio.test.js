import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readAudioPreferences, writeAudioPreferences } from "../../www/js/jungleLudo/audioPreferences.js";

const html = await readFile(new URL("../../jungle-ludo/index.html", import.meta.url), "utf8");
const script = await readFile(new URL("../../www/js/jungleLudo/playable.js", import.meta.url), "utf8");
const css = await readFile(new URL("../../www/css/jungle-ludo.css", import.meta.url), "utf8");

test("dice and pawn controls expose keyboard operation and accessible names", () => {
  assert.match(html, /id="rollDice"[^>]*aria-label="Roll dice"[^>]*aria-keyshortcuts="Enter Space"/);
  assert.match(script, /button\.setAttribute\("aria-label", `Select \$\{tokenId/);
  assert.match(script, /button\.setAttribute\("aria-keyshortcuts", "Enter Space"\)/);
  assert.match(script, /rollButton\.addEventListener\("click"/);
});

test("turn status is announced and uses a high-contrast mobile indicator", () => {
  assert.match(html, /id="turnCard" role="status" aria-live="polite"/);
  assert.match(css, /\.turn-card strong\{color:#ffe08a/);
  assert.match(css, /button:focus-visible,summary:focus-visible/);
});

test("safe and power tile guidance is keyboard-collapsible and descriptive", () => {
  assert.match(html, /<details class="legend-drawer">/);
  assert.match(html, /<summary>Safe Tile &amp; Power Tile guide<\/summary>/);
  assert.match(html, /Shield Safe Tile:<\/strong> pawns are protected from capture/);
  assert.match(html, /\+3 steps:<\/strong> move three extra spaces/);
  assert.match(html, /Swap:<\/strong> exchange positions/);
});

test("audio preferences persist all three toggles", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const prefs = { muteAll: true, sfxMuted: true, ambienceEnabled: true };
  assert.equal(writeAudioPreferences(prefs, storage), true);
  assert.deepEqual(readAudioPreferences(storage), prefs);
});

test("private or unavailable storage never throws and falls back safely", () => {
  const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.deepEqual(readAudioPreferences(blocked), { muteAll: false, sfxMuted: false, ambienceEnabled: false });
  assert.equal(writeAudioPreferences({ muteAll: true }, blocked), false);
  assert.match(script, /readAudioPreferences\(\)/);
  assert.match(script, /writeAudioPreferences\(audioPreferences\)/);
  assert.match(script, /if \(muted \|\| muteAll\) return/);
});

test("persistent Mute All, SFX and Ambience controls expose pressed state", () => {
  for (const id of ["muteAllButton", "muteButton", "ambienceButton"]) {
    assert.ok(html.includes(`id="${id}"`));
  }
  assert.match(script, /muteAllButton\.setAttribute\("aria-pressed"/);
  assert.match(script, /sfxButton\.setAttribute\("aria-pressed"/);
  assert.match(script, /ambienceButton\.setAttribute\("aria-pressed"/);
});
