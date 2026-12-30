import test from "node:test";
import assert from "node:assert/strict";
import { stat, readFile } from "node:fs/promises";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";
import { getSceneQualityProfile } from "../../www/js/jungleLudo/sceneConfig.js";
import { createGame } from "../../www/js/jungleLudo/gameEngine.js";
import { serializeGameState } from "../../www/js/jungleLudo/gameStateCodec.js";
import { createJungleLudoSaveStore } from "../../www/js/jungleLudo/gameSaveStore.js";
import { JUNGLE_LUDO_PERFORMANCE_BUDGET, validateJungleLudoAssetBudget } from "../../www/js/jungleLudo/performanceBudget.js";

const assetNames = ["fox.glb", "jungle_tree.glb", "lion.glb", "monkey.glb", "pedestal.glb", "rat.glb", "snake.glb", "turtle.glb", "wooden_dice.glb"];
const assetRoot = new URL("../../assets/jungle-ludo/", import.meta.url);
function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), values };
}

test("jl-086 low-end profile has a documented 30 FPS frame and rendering budget", () => {
  const low = getSceneQualityProfile("low");
  assert.equal(JUNGLE_LUDO_PERFORMANCE_BUDGET.targetFps, 30);
  assert.ok(JUNGLE_LUDO_PERFORMANCE_BUDGET.frameBudgetMs <= 33.34);
  assert.equal(low.pixelRatioCap, 1);
  assert.equal(low.shadows, false);
  assert.equal(low.fireflyCount, 12);
});

test("jl-087 all nine tracked GLBs remain within per-asset, total and decoded-memory budgets", async () => {
  const assets = await Promise.all(assetNames.map(async name => ({ name, bytes: (await stat(new URL(name, assetRoot))).size })));
  const result = validateJungleLudoAssetBudget(assets);
  assert.equal(result.ok, true);
  assert.equal(result.assetCount, 9);
  assert.ok(result.totalBytes < JUNGLE_LUDO_PERFORMANCE_BUDGET.maxGlbTotalBytes);
  assert.ok(result.estimatedDecodedBytes <= JUNGLE_LUDO_PERFORMANCE_BUDGET.maxEstimatedDecodedBytes);
  assert.equal(validateJungleLudoAssetBudget([{ name: "large.glb", bytes: 600 * 1024 }]).ok, false);
});

test("jl-088 staged save recovers the newest valid snapshot after an interrupted commit", () => {
  const storage = memoryStorage();
  let now = 100;
  const store = createJungleLudoSaveStore(storage, { now: () => now });
  const first = createGame({ seed: 5 });
  store.save(first);
  const second = createGame({ seed: 9 });
  now = 200;
  storage.setItem("jungle-ludo-save.staging", JSON.stringify({
    schemaVersion: 1, savedAt: now, serializedState: serializeGameState(second)
  }));
  const loaded = store.load();
  assert.equal(loaded.savedAt, 200);
  assert.equal(loaded.recoveredFromStaging, true);
  assert.deepEqual(loaded.game, second);
});

test("jl-088 invalid or corrupt snapshots are ignored and clear removes both slots", () => {
  const storage = memoryStorage();
  const store = createJungleLudoSaveStore(storage);
  storage.setItem("jungle-ludo-save", "{broken");
  storage.setItem("jungle-ludo-save.staging", JSON.stringify({ schemaVersion: 99, savedAt: 1, serializedState: "{}" }));
  assert.equal(store.load(), null);
  store.save(createGame({ seed: 12 }));
  store.clear();
  assert.equal(store.load(), null);
});

test("jl-089 visual regression checklist covers board, HUD, VFX, audio and display modes", async () => {
  const doc = await readFile(new URL("../../docs/jungle-ludo/ANDROID_PERFORMANCE_AND_QA.md", import.meta.url), "utf8");
  for (const phrase of ["Portrait", "Landscape", "Crown Cave", "capture", "reduced motion", "mute", "safe-area", "low-end"]) {
    assert.ok(doc.toLowerCase().includes(phrase.toLowerCase()), "missing visual QA coverage: " + phrase);
  }
});

test("jl-090 Android QA matrix includes compact, standard, large and tablet viewports", async () => {
  const doc = await readFile(new URL("../../docs/jungle-ludo/ANDROID_PERFORMANCE_AND_QA.md", import.meta.url), "utf8");
  for (const size of ["360×640", "393×873", "412×915", "800×1280"]) assert.ok(doc.includes(size));
  assert.equal(BOARD_CONFIG.players.length, 4);
});
