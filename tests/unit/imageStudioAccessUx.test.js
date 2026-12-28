import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../../www/js/app.js");
const shell = read("../../www/js/prototype/prototypeShell.js");
const html = read("../../index.html");
const css = read("../../www/css/titan-premium.css");
const gate = read("../../server/security/gate.js");

test("Image-to-3D preview is responsive and never cropped", () => {
  assert.match(css, /\.image-preview\{[^}]*max-width:100%[^}]*height:auto[^}]*object-fit:contain[^}]*border-radius:/);
  assert.match(css, /\.image-preview-wrap\{[^}]*max-width:100%/);
});

test("Select Image uses a clean accessible custom file control", () => {
  assert.match(html, /class="file-upload-label"[^>]*for="imageUpload"/);
  assert.match(css, /\.file-upload-label input\[type=file\]\{[^}]*clip:rect\(0,0,0,0\)/);
  assert.match(css, /\.file-upload-label:focus-within\{outline:2px solid/);
});

test("Image generation errors reset and hide stale progress", () => {
  assert.match(app, /progressWrap\?\.classList\.add\("hidden"\)/);
  assert.match(app, /if \(progressFill\) progressFill\.style\.width = "0%"/);
  assert.match(app, /Access code is missing or incorrect\. Open AI Chat → Private owner access code/);
});

test("AI Chat clearly explains where to save the Render owner code", () => {
  assert.match(shell, /Private owner access code/);
  assert.match(shell, /same TITAN_ACCESS_CODE configured in Render/);
  assert.match(html, /AI Chat → Private owner access code/);
});

test("owner gate remains fail-closed and zero-spend policy is not a network ban", () => {
  assert.match(gate, /TITAN_ACCESS_CODE/);
  assert.match(gate, /deny\(401, "UNAUTHORIZED", "Access code is missing or incorrect\."/);
  assert.match(gate, /if \(!timingSafeEqual\(digest\(given\), digest\(expected\)\)\)/);
  assert.match(shell, /Public web research and free-tier tools are allowed/);
  assert.match(shell, /paid calls and billing remain blocked/);
});
