import test from "node:test";
import assert from "node:assert/strict";
import { JUNGLE_LUDO_ASSETS, createGalleryManifest, formatAssetSize } from "../../www/js/studioAssetGallery.js";

test("gallery manifest includes the nine verified Jungle Ludo GLBs exactly once", () => {
  const expected = ["lion", "snake", "monkey", "turtle", "fox", "rat", "jungle_tree", "wooden_dice", "pedestal"];
  assert.deepEqual(JUNGLE_LUDO_ASSETS.map(asset => asset.id), expected);
  assert.equal(new Set(JUNGLE_LUDO_ASSETS.map(asset => asset.file)).size, 9);
  for (const asset of JUNGLE_LUDO_ASSETS) {
    assert.ok(asset.file.endsWith(".glb"));
    assert.ok(asset.sizeBytes > 0);
    assert.match(asset.gitBlobSha, /^[a-f0-9]{40}$/);
  }
});

test("gallery manifest builds direct preview/download URLs and readable sizes", () => {
  const manifest = createGalleryManifest();
  assert.equal(manifest.length, 9);
  assert.equal(manifest[0].url, "./assets/jungle-ludo/lion.glb");
  assert.equal(manifest[0].sizeLabel, "61.1 KB");
  assert.equal(formatAssetSize(0), "0 B");
  assert.equal(formatAssetSize(-1), "Unknown size");
});
