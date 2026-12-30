import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { JUNGLE_LUDO_ASSET_FILES, resolveJungleLudoAssetUrls } from "../../www/js/jungleLudo/assetUrls.js";

const root = resolve(import.meta.dirname, "../..");
const requiredFiles = Object.values(JUNGLE_LUDO_ASSET_FILES);

test("all nine Jungle Ludo GLB source assets exist", async () => {
  assert.equal(requiredFiles.length, 9);
  for (const filename of requiredFiles) {
    const file = await stat(resolve(root, "assets/jungle-ludo", filename));
    assert.ok(file.isFile(), filename);
    assert.ok(file.size > 0, filename);
  }
});

test("GLB URLs resolve beneath the GitHub Pages project base", () => {
  const urls = resolveJungleLudoAssetUrls({
    baseUrl: "/ai-3d-forg/",
    origin: "https://polycarbindustries-ops.github.io"
  });
  assert.deepEqual(Object.keys(urls).sort(), Object.keys(JUNGLE_LUDO_ASSET_FILES).sort());
  for (const filename of requiredFiles) {
    assert.ok(Object.values(urls).includes(`https://polycarbindustries-ops.github.io/ai-3d-forg/assets/jungle-ludo/${filename}`));
  }
});

test("GLB URLs also resolve from a relative base in embedded builds", () => {
  const urls = resolveJungleLudoAssetUrls({ baseUrl: "./", origin: "https://example.test" });
  assert.equal(urls.lion, "https://example.test/assets/jungle-ludo/lion.glb");
});

test("root GitHub Pages entry is the playable game, not the TITAN workspace", async () => {
  const html = await readFile(resolve(root, "index.html"), "utf8");
  assert.match(html, /Jungle Ludo/);
  assert.match(html, /www\/js\/jungleLudo\/playable\.js/);
  assert.match(html, /www\/css\/jungle-ludo\.css/);
  assert.doesNotMatch(html, /titanWorkspaceNav|titanDashboard|prototypeShell\.js|AI Chat|3D Studio/);
});

test("the nested /jungle-ludo route remains a playable standalone entry", async () => {
  const html = await readFile(resolve(root, "jungle-ludo/index.html"), "utf8");
  assert.match(html, /Jungle Ludo/);
  assert.match(html, /playable\.js/);
});

test("Jungle scene creates its cleanup registry before registering lifecycle cleanup", async () => {
  const scene = await readFile(resolve(root, "www/js/jungleLudo/jungleScene3D.js"), "utf8");
  const createAt = scene.indexOf("export function createJungleScene");
  const registryAt = scene.indexOf("const cleanupRegistry = createCleanupRegistry();", createAt);
  const firstUseAt = scene.indexOf("cleanupRegistry.add(", createAt);
  const disposeAt = scene.indexOf("cleanupRegistry.dispose();", createAt);
  assert.ok(createAt >= 0, "scene factory exists");
  assert.ok(registryAt > createAt, "registry is scoped inside the scene factory");
  assert.ok(firstUseAt > registryAt, "registry is initialized before the first cleanup registration");
  assert.ok(disposeAt > firstUseAt, "scene disposal releases registered resources");
  assert.doesNotMatch(scene.slice(createAt), /cleanupRegistry is not defined/);
});
