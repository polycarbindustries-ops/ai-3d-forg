import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const css = read("../../www/css/titan-light-theme.css");
const html = read("../../index.html");
const app = read("../../www/js/app.js");

test("soft light theme is loaded by default and overrides dark system preference", () => {
  assert.match(html, /jungle-ludo\.css/);
  assert.doesNotMatch(html, /titan-light-theme\.css/);
  assert.match(html, /theme-color" content="#14281c"/);
  assert.match(css, /--titan-bg:#f7f7f8/);
  assert.match(css, /--titan-panel:#ffffff/);
  assert.match(css, /--titan-line:#e5e7eb/);
  assert.match(css, /--titan-blue:#2563eb/);
  assert.match(css, /color-scheme:light!important/);
});

test("workspace cards, controls, chat and bottom navigation use readable light surfaces", () => {
  for (const selector of [".card,.titan-workspace-card", ".titan-workspace-nav", ".titan-chat-sidebar,.titan-chat-form", ".titan-message", ".prompt-input", ".file-upload-label"]) {
    assert.ok(css.includes(selector), "missing light theme selector: " + selector);
  }
  assert.match(css, /\.titan-workspace-nav button\.active\{[^}]*background:#2563eb!important/);
  assert.match(css, /@media\(max-width:600px\)[\s\S]*\.titan-workspace-nav\{[^}]*background:rgba\(255,255,255/);
});

test("Image-to-3D progress is reset and hidden after failed protected requests", () => {
  assert.match(app, /progressWrap\?\.classList\.add\("hidden"\)/);
  assert.match(app, /if \(progressFill\) progressFill\.style\.width = "0%"/);
  assert.match(app, /Access code is missing or incorrect\. Open AI Chat → Private owner access code/);
});

test("root web entry launches Jungle Ludo without TITAN workspace UI", () => {
  assert.match(html, /<title>Jungle Ludo/);
  assert.match(html, /www\\/js\\/jungleLudo\\/playable\\.js/);
  assert.doesNotMatch(html, /titanWorkspaceNav|titanDashboard|prototypeShell\\.js|AI Chat|3D Studio/);
});
