import test from "node:test";
import assert from "node:assert/strict";
import { parseTextBlueprint, validateTextBlueprint, validateImageBlueprint } from "../../www/js/procedural/blueprintValidation.js";

const valid = { schemaVersion: 1, mode: "text", prompt: "A small robot", shape: "robot", style: "Realistic", quality: "Standard" };

test("parses and normalizes a valid text blueprint", () => {
  const result = parseTextBlueprint(JSON.stringify(valid));
  assert.equal(result.shape, "robot");
  assert.equal(result.prompt, "A small robot");
});

test("rejects malformed JSON and unknown blueprint fields", () => {
  assert.throws(() => parseTextBlueprint("{broken"), /malformed/);
  assert.throws(() => validateTextBlueprint({ ...valid, execute: true }), /unsupported fields/);
});

test("rejects unsafe prompt length, shape, style and schema versions", () => {
  assert.throws(() => validateTextBlueprint({ ...valid, prompt: "x".repeat(301) }), /1 to 300/);
  assert.throws(() => validateTextBlueprint({ ...valid, shape: "custom-script" }), /geometry registry/);
  assert.throws(() => validateTextBlueprint({ ...valid, style: "unknown" }), /style or quality/);
  assert.throws(() => validateTextBlueprint({ ...valid, schemaVersion: 2 }), /schema/);
});

test("accepts a bounded image blueprint without provider calls", () => {
  const result = validateImageBlueprint({ mimeType: "image/png", size: 1024, width: 1024, height: 768 });
  assert.equal(result.mode, "image-relief");
  assert.equal(result.providerCalls, 0);
});

test("rejects unsupported image MIME, oversized files and unsafe decode dimensions", () => {
  assert.throws(() => validateImageBlueprint({ mimeType: "image/svg+xml", size: 1, width: 10, height: 10 }), /MIME/);
  assert.throws(() => validateImageBlueprint({ mimeType: "image/png", size: 7 * 1024 * 1024 + 1, width: 10, height: 10 }), /7 MB/);
  assert.throws(() => validateImageBlueprint({ mimeType: "image/png", size: 1, width: 10000, height: 10000 }), /decode budget/);
  assert.throws(() => validateImageBlueprint({ mimeType: "image/png", size: 1, width: 10, height: 10, maxTextureSide: 4096 }), /texture size/);
});
