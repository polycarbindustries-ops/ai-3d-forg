import test from "node:test";
import assert from "node:assert/strict";
import {
  getImageOptimizationPreset,
  getOptimizedDimensions,
  prepareImageFor3D
} from "../../www/js/imageOptimizer.js";

test("provides predictable compute-saving presets", () => {
  assert.equal(getImageOptimizationPreset("original"), null);
  assert.equal(getImageOptimizationPreset("balanced"), 1536);
  assert.equal(getImageOptimizationPreset("lightweight"), 1024);
  assert.equal(getImageOptimizationPreset("unknown"), 1536);
});

test("resizes the longest edge without changing aspect ratio or upscaling", () => {
  assert.deepEqual(getOptimizedDimensions(4000, 2000, 1000), { width: 1000, height: 500 });
  assert.deepEqual(getOptimizedDimensions(800, 600, 1000), { width: 800, height: 600 });
  assert.deepEqual(getOptimizedDimensions(2000, 4000, 1000), { width: 500, height: 1000 });
});

test("rejects invalid dimensions", () => {
  assert.throws(() => getOptimizedDimensions(0, 100, 100), /positive numbers/);
  assert.throws(() => getOptimizedDimensions(100, NaN, 100), /positive numbers/);
});

test("keeps the original file when browser image codecs are unavailable", async () => {
  const file = { size: 5000, type: "image/png", name: "source.png" };
  const result = await prepareImageFor3D(file, "balanced");
  assert.equal(result.file, file);
  assert.equal(result.optimized, false);
  assert.equal(result.originalBytes, 5000);
  assert.equal(result.preparedBytes, 5000);
});

test("requires a valid file-like input", async () => {
  await assert.rejects(() => prepareImageFor3D(null), /valid image file/);
});
