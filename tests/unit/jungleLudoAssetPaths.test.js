import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../www/js/jungleLudo/jungleScene3D.js", import.meta.url), "utf8");
const assets = [
  "lion", "snake", "monkey", "turtle", "fox", "rat",
  "jungle_tree", "wooden_dice", "pedestal"
];

test("Jungle Ludo GLB URLs are rooted at the configured Vite deployment base", () => {
  assert.match(source, /new URL\("assets\/jungle-ludo\/", new URL\(import\.meta\.env\.BASE_URL, window\.location\.origin\)\)/);
  for (const asset of assets) {
    assert.match(source, new RegExp(asset + ': `\\$\\{JUNGLE_ASSET_BASE_URL\\}' + asset + '\\.glb`'));
  }
  assert.doesNotMatch(source, /\.\.\/\.\.\/\.\.\/assets\/jungle-ludo\//);
});
