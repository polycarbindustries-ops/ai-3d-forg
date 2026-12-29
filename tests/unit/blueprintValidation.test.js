import test from "node:test";
import assert from "node:assert/strict";
import { parseTextBlueprint, validateTextBlueprint, validateImageBlueprint, parseProviderTextBlueprint, resolveTextBlueprintOrFallback } from "../../www/js/procedural/blueprintValidation.js";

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

test("accepts only the Groq, Gemini and Cloudflare blueprint provider allowlist", () => {
  for (const provider of ["groq", "gemini", "cloudflare"]) {
    assert.equal(parseProviderTextBlueprint(valid, provider).provider, provider);
  }
  assert.throws(() => parseProviderTextBlueprint(valid, "huggingface"), /not allowlisted/);
});

test("parses fenced provider JSON and rejects incomplete or malformed provider output", () => {
  const parsed = parseProviderTextBlueprint(["```json", JSON.stringify(valid), "```"].join("\n"), "groq");
  assert.equal(parsed.blueprint.shape, "robot");
  assert.throws(() => parseProviderTextBlueprint("{broken", "gemini"), /malformed/);
  assert.throws(() => parseProviderTextBlueprint({ ...valid, shape: undefined }, "cloudflare"), /geometry registry/);
});

test("invalid provider blueprint resolves to validated local fallback without provider execution", () => {
  const fallback = { ...valid, prompt: "A fallback house", shape: "house" };
  const result = resolveTextBlueprintOrFallback({ incomplete: true }, "groq", fallback);
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.blueprint.shape, "house");
  assert.match(result.fallbackReason, /unsupported fields/);
});

test("workflow exposes guarded one-click recovery, start and APK inputs", async () => {
  const { readFile } = await import("node:fs/promises");
  const workflow = await readFile(new URL("../../.github/workflows/titan-3d-auto-runner.yml", import.meta.url), "utf8");
  for (const input of ["requeueBlocked:", "startSprint:", "buildApk:"]) assert.ok(workflow.includes(input));
  assert.ok(workflow.includes("secrets.TITAN_ACCESS_CODE"));
  assert.ok(workflow.includes('"Authorization": "Bearer " + accessCode'));
  assert.ok(workflow.includes("/api/sprint/bot/recovery"));
  assert.ok(workflow.includes("TITAN_ZERO_SPEND_CONFIRMED: \"true\""));
});
