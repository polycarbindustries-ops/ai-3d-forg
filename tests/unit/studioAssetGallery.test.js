import test from "node:test";
import assert from "node:assert/strict";
import { JUNGLE_LUDO_ASSETS, createGalleryManifest, formatAssetSize, checkGalleryAssetAvailability } from "../../www/js/studioAssetGallery.js";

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
  assert.equal(new URL(manifest[0].url).pathname, "/assets/jungle-ludo/lion.glb");
  assert.equal(manifest[0].sizeLabel, "61.1 KB");
  assert.equal(formatAssetSize(0), "0 B");
  assert.equal(formatAssetSize(-1), "Unknown size");
});

test("gallery availability reports missing assets and supports a successful retry", async () => {
  let attempt = 0;
  const fetchImpl = async (url, options) => {
    assert.equal(options.method, "HEAD");
    attempt += 1;
    return { ok: attempt > 1, status: attempt > 1 ? 200 : 404 };
  };
  const first = await checkGalleryAssetAvailability({ assets: JUNGLE_LUDO_ASSETS.slice(0, 1), fetchImpl });
  assert.equal(first.checked, 1);
  assert.equal(first.available, 0);
  assert.equal(first.missing[0].file, "lion.glb");
  const retry = await checkGalleryAssetAvailability({ assets: JUNGLE_LUDO_ASSETS.slice(0, 1), fetchImpl });
  assert.equal(retry.available, 1);
  assert.equal(retry.missing.length, 0);
});

test("gallery availability turns network failures into a visible missing state and supports empty manifests", async () => {
  const failed = await checkGalleryAssetAvailability({
    assets: JUNGLE_LUDO_ASSETS.slice(0, 1),
    fetchImpl: async () => { throw new Error("offline"); }
  });
  assert.equal(failed.missing[0].error, "offline");
  const empty = await checkGalleryAssetAvailability({ assets: [], fetchImpl: async () => { throw new Error("must not run"); } });
  assert.deepEqual(empty, { checked: 0, available: 0, missing: [] });
});
