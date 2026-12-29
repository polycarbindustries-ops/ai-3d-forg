import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const htmlUrl = new URL("../../jungle-ludo/index.html", import.meta.url);
const cssUrl = new URL("../../www/css/jungle-ludo.css", import.meta.url);
const html = await readFile(htmlUrl, "utf8");
const css = await readFile(cssUrl, "utf8");

test("Jungle Ludo viewport opts into display cutout and safe-area handling", () => {
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.match(css, /env\(safe-area-inset-right\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /env\(safe-area-inset-left\)/);
});

test("Jungle Ludo prevents browser pull-to-refresh while preserving scene pan gestures", () => {
  assert.match(css, /html\s*\{[^}]*overscroll-behavior-y\s*:\s*none/s);
  assert.match(css, /body\s*\{[^}]*overscroll-behavior-y\s*:\s*none/s);
  assert.match(css, /\.scene-frame\s*\{[^}]*touch-action\s*:\s*pan-y/s);
});

test("Jungle Ludo controls use manipulation touch action to avoid double-tap zoom", () => {
  assert.match(css, /button,summary,select,input\s*\{[^}]*touch-action\s*:\s*manipulation/s);
  assert.match(css, /\.primary-button[^}]*touch-action\s*:\s*manipulation/s);
});

test("Jungle Ludo Pages and WebView entry assets remain relative and resolve", async () => {
  assert.match(html, /href="\.\.\/www\/css\/jungle-ludo\.css"/);
  assert.match(html, /src="\.\.\/www\/js\/jungleLudo\/playable\.js"/);
  await readFile(new URL("../www/css/jungle-ludo.css", htmlUrl));
  await readFile(new URL("../www/js/jungleLudo/playable.js", htmlUrl));
});
