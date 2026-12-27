import test from "node:test";
import assert from "node:assert/strict";
import { classifyProceduralPrompt } from "../../www/js/procedural/textTo3d.js";

test("classifies common object prompts into deterministic procedural templates", () => {
  assert.equal(classifyProceduralPrompt("A realistic red sports car"), "vehicle");
  assert.equal(classifyProceduralPrompt("A small wooden house"), "house");
  assert.equal(classifyProceduralPrompt("Friendly robot helper"), "robot");
  assert.equal(classifyProceduralPrompt("A pine tree in a field"), "tree");
  assert.equal(classifyProceduralPrompt("A futuristic spaceship"), "spaceship");
});

test("uses an abstract geometry template for unsupported prompt types", () => {
  assert.equal(classifyProceduralPrompt("A magical crystal sculpture"), "abstract");
});

test("handles empty and non-string input safely", () => {
  assert.equal(classifyProceduralPrompt(""), "abstract");
  assert.equal(classifyProceduralPrompt(null), "abstract");
});
