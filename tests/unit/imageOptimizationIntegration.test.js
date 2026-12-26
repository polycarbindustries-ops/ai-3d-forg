import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../../www/js/app.js", import.meta.url), "utf8");
const agent = readFileSync(new URL("../../www/js/agent.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../../www/css/main.css", import.meta.url), "utf8");

test("Image-to-3D studio exposes accessible compute profiles and feedback", () => {
  assert.match(html, /for="imageOptimizationMode"/);
  assert.match(html, /value="balanced"/);
  assert.match(html, /value="lightweight"/);
  assert.match(html, /value="original"/);
  assert.match(html, /id="imageOptimizationStatus"[^>]*role="status"[^>]*aria-live="polite"/);
});

test("both image generation paths use the shared local optimizer", () => {
  assert.match(app, /import \{ prepareImageFor3D \} from "\.\/imageOptimizer\.js"/);
  assert.match(app, /prepareImageFor3D\(imageFile, imageOptimizationMode\?\.value/);
  assert.match(agent, /import \{ prepareImageFor3D \} from "\.\/imageOptimizer\.js"/);
  assert.match(agent, /prepareImageFor3D\(agentState\.imageFile, mode\)/);
});

test("AI Agent exposes the same compute profiles with a clear fallback note", () => {
  assert.match(agent, /id="agentOptimizationMode"/);
  assert.match(agent, /value="lightweight"/);
  assert.match(agent, /value="original"/);
  assert.match(agent, /optimization was unnecessary or unavailable/);
});

test("compute controls retain responsive and keyboard focus styling", () => {
  assert.match(css, /\.compute-select/);
  assert.match(css, /\.compute-select:focus-visible/);
});
