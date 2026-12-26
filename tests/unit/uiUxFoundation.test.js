import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../../www/css/main.css", import.meta.url), "utf8");

test("primary navigation points to real application sections", () => {
  assert.match(html, /<nav class="primary-nav" aria-label="Main navigation">/);
  for (const id of ["textTo3DPanel", "viewer", "titanSecurityPanel"]) {
    assert.match(html, new RegExp(`href="#${id}"`));
    assert.match(html, new RegExp(`id="${id}"`));
  }
});

test("main content and dynamic status are accessible", () => {
  assert.match(html, /class="skip-link" href="#mainContent"/);
  assert.match(html, /id="mainContent"/);
  assert.match(html, /id="status" class="status-text" role="status" aria-live="polite"/);
  assert.match(html, /for="promptInput" class="field-label"/);
});

test("responsive layouts, keyboard focus and reduced motion are defined", () => {
  assert.match(css, /@media \(min-width: 900px\)/);
  assert.match(css, /@media \(max-width: 680px\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
