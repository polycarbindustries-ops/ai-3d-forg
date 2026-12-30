import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";
import { boardToWorld, getPathWorldPosition, getPawnAsset, getHudState, PAWN_ASSET_MAP, getCameraFraming, getPawnNavigationAnchors, PAWN_COLLISION_RADIUS, getSceneQualityProfile, SCENE_QUALITY_PROFILES, BOARD_READABILITY_RULES, loadSceneAssetWithFallback, loadCrownCaveAssetWithFallback, isWithinCrownCaveInteraction, CROWN_CAVE_INTERACTION, CROWN_CAVE_LAYOUT, CROWN_CAVE_LIGHTING, CROWN_CAVE_SCENE_MANIFEST } from "../../www/js/jungleLudo/sceneConfig.js";
import { createGame } from "../../www/js/jungleLudo/gameEngine.js";

test("board coordinates map to centered Three.js X/Z positions", () => {
  assert.deepEqual(boardToWorld({ x: 6.5, y: 6.5 }), { x: 0, y: 0, z: 0 });
  const corner = boardToWorld({ x: 0, y: 13 }, 0.25);
  assert.ok(Math.abs(corner.x + 3.64) < 1e-9);
  assert.equal(corner.y, 0.25);
  assert.ok(Math.abs(corner.z - 3.64) < 1e-9);
  const firstTile = getPathWorldPosition(0);
  assert.ok(Math.abs(firstTile.x + 3.64) < 1e-9);
  assert.equal(firstTile.y, 0.22);
  assert.ok(Math.abs(firstTile.z + 3.64) < 1e-9);
  assert.throws(() => getPathWorldPosition(52), RangeError);
});

test("all six pawn GLBs and three scene prop GLBs have safe fallback mappings", () => {
  for (const kind of ["lion", "snake", "monkey", "turtle", "fox", "rat", "jungle_tree", "wooden_dice", "pedestal"]) {
    const asset = getPawnAsset(kind);
    assert.equal(asset.file, PAWN_ASSET_MAP[kind].file);
    assert.equal(typeof asset.fallback, "string");
    assert.ok(asset.file.endsWith(".glb"));
  }
  assert.deepEqual(getPawnAsset("missing"), { file: null, fallback: "pawn" });
});

test("HUD state reflects current player, pending choices, and win status", () => {
  const game = createGame();
  const idle = getHudState(game);
  assert.equal(idle.currentPlayerId, "amber");
  assert.equal(idle.currentPlayerLabel, "Amber");
  assert.equal(idle.canRoll, true);
  const choosing = getHudState(game, ["amber-1", "amber-2"]);
  assert.equal(choosing.canRoll, false);
  assert.deepEqual(choosing.legalMoves, ["amber-1", "amber-2"]);
  game.status = "won";
  game.winner = "amber";
  assert.equal(getHudState(game).status, "won");
  assert.equal(getHudState(game).canRoll, false);
});

test("world path positions follow boardConfig path coordinates", () => {
  for (const tile of BOARD_CONFIG.path) {
    const position = getPathWorldPosition(tile.index);
    assert.equal(position.x, (tile.x - 6.5) * 0.56);
    assert.equal(position.z, (tile.y - 6.5) * 0.56);
  }
});

test("camera framing keeps landscape baseline and modestly widens portrait view", () => {
  assert.deepEqual(getCameraFraming(1.6), { fov: 42, distanceScale: 1 });
  assert.deepEqual(getCameraFraming(0.6), { fov: 47, distanceScale: 1.18 });
  assert.deepEqual(getCameraFraming(0), { fov: 42, distanceScale: 1 });
  assert.deepEqual(getCameraFraming(Number.NaN), { fov: 42, distanceScale: 1 });
});


test("pawn navigation anchors cover every route and home tile with stable collision bounds", () => {
  const anchors = getPawnNavigationAnchors();
  assert.equal(anchors.length, 52 + 24);
  assert.equal(new Set(anchors.map(anchor => anchor.id)).size, anchors.length);
  assert.equal(anchors.filter(anchor => anchor.kind === "route").length, 52);
  assert.equal(anchors.filter(anchor => anchor.kind === "home").length, 24);
  assert.ok(anchors.every(anchor => anchor.radius === PAWN_COLLISION_RADIUS && anchor.y === 0.22));
  assert.equal(anchors[0].id, "route-0");
  assert.ok(Math.abs(anchors[0].x + 3.64) < 1e-9);
  assert.ok(Math.abs(anchors[0].z + 3.64) < 1e-9);
});

test("scene quality profiles are bounded, deterministic and fall back to balanced", () => {
  assert.deepEqual(getSceneQualityProfile("low"), SCENE_QUALITY_PROFILES.low);
  assert.deepEqual(getSceneQualityProfile("balanced"), SCENE_QUALITY_PROFILES.balanced);
  assert.deepEqual(getSceneQualityProfile("high"), SCENE_QUALITY_PROFILES.high);
  assert.deepEqual(getSceneQualityProfile("unknown"), SCENE_QUALITY_PROFILES.balanced);
  assert.equal(SCENE_QUALITY_PROFILES.low.shadows, false);
  assert.equal(SCENE_QUALITY_PROFILES.low.pixelRatioCap, 1);
  assert.ok(SCENE_QUALITY_PROFILES.high.pixelRatioCap <= 2);
  assert.ok(SCENE_QUALITY_PROFILES.low.fireflyCount < SCENE_QUALITY_PROFILES.balanced.fireflyCount);
});

test("board tile readability keeps normal, safe, boost and swap styles distinct", () => {
  assert.deepEqual(Object.keys(BOARD_READABILITY_RULES), ["normal", "safe", "boost", "swap"]);
  assert.equal(new Set(Object.values(BOARD_READABILITY_RULES).map(style => style.color)).size, 4);
  assert.ok(BOARD_READABILITY_RULES.safe.emissiveIntensity > 0);
  assert.ok(BOARD_READABILITY_RULES.boost.emissiveIntensity > 0);
  assert.ok(BOARD_READABILITY_RULES.swap.emissiveIntensity > 0);
  assert.ok(BOARD_READABILITY_RULES.normal.emissiveIntensity === 0);
});

test("scene asset loader returns loaded assets and deterministic fallback on failure", async () => {
  const loaded = { scene: "loaded-scene" };
  assert.equal(await loadSceneAssetWithFallback(async () => loaded, () => "fallback"), loaded);
  const failure = new Error("asset missing");
  let reported = null;
  const fallback = await loadSceneAssetWithFallback(async () => { throw failure; }, () => "procedural-fallback", error => { reported = error; });
  assert.equal(fallback, "procedural-fallback");
  assert.equal(reported, failure);
  await assert.rejects(loadSceneAssetWithFallback(null, () => "fallback"), /loader and fallback factory are required/);
});


test("Crown Cave silhouette, pedestal placement and camera clearance stay within the scene contract", () => {
  assert.equal(CROWN_CAVE_LAYOUT.centerX, 0);
  assert.equal(CROWN_CAVE_LAYOUT.centerZ, 0);
  assert.ok(CROWN_CAVE_LAYOUT.baseBottomRadius > CROWN_CAVE_LAYOUT.baseTopRadius);
  assert.ok(CROWN_CAVE_LAYOUT.baseHeight > 0);
  assert.ok(CROWN_CAVE_LAYOUT.entranceRadius > CROWN_CAVE_LAYOUT.entranceTubeRadius);
  assert.equal(CROWN_CAVE_LAYOUT.pedestalY, 0.12);
  assert.equal(CROWN_CAVE_LAYOUT.pedestalScale, 0.7);
  assert.ok(CROWN_CAVE_LAYOUT.navigationClearanceRadius > CROWN_CAVE_LAYOUT.baseBottomRadius);
  assert.ok(CROWN_CAVE_LAYOUT.cameraMinimumDistance > CROWN_CAVE_LAYOUT.navigationClearanceRadius);
  assert.equal(BOARD_CONFIG.crownCave.x, 6.5);
  assert.equal(BOARD_CONFIG.crownCave.y, 6.5);
});

test("Crown Cave emissive lighting keeps entrance, crown and runes legible", () => {
  assert.ok(CROWN_CAVE_LIGHTING.entrance.emissiveIntensity > 0);
  assert.ok(CROWN_CAVE_LIGHTING.crown.emissiveIntensity > 0);
  assert.ok(CROWN_CAVE_LIGHTING.runes.emissiveIntensity > CROWN_CAVE_LIGHTING.crown.emissiveIntensity);
  assert.ok(CROWN_CAVE_LIGHTING.crown.metalness >= 0 && CROWN_CAVE_LIGHTING.crown.metalness <= 1);
  assert.ok(CROWN_CAVE_LIGHTING.crown.roughness >= 0 && CROWN_CAVE_LIGHTING.crown.roughness <= 1);
});

test("Crown Cave scene manifest has unique required parts and safe asset fallbacks", () => {
  const ids = CROWN_CAVE_SCENE_MANIFEST.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, ["cave-base", "entrance-rim", "central-pedestal", "crown-landmark", "cave-runes"]);
  assert.ok(CROWN_CAVE_SCENE_MANIFEST.every(item => item.required && typeof item.fallback === "string" && item.fallback.length > 0));
  for (const item of CROWN_CAVE_SCENE_MANIFEST) {
    if (item.type === "asset") {
      const asset = getPawnAsset(item.assetKey);
      assert.ok(asset.file && asset.file.endsWith(".glb"));
      assert.equal(asset.fallback, item.fallback);
    } else {
      assert.equal(item.type, "procedural");
      assert.equal(item.assetKey, null);
    }
  }
});


test("Crown Cave interaction trigger uses a finite bounded cylinder and rejects invalid points", () => {
  assert.equal(isWithinCrownCaveInteraction({ x: 0, y: 0, z: 0 }), true);
  assert.equal(isWithinCrownCaveInteraction({ x: CROWN_CAVE_INTERACTION.radius, y: 1, z: 0 }), true);
  assert.equal(isWithinCrownCaveInteraction({ x: CROWN_CAVE_INTERACTION.radius + 0.01, y: 1, z: 0 }), false);
  assert.equal(isWithinCrownCaveInteraction({ x: 0, y: CROWN_CAVE_INTERACTION.maximumY + 0.01, z: 0 }), false);
  assert.equal(isWithinCrownCaveInteraction({ x: 0, y: CROWN_CAVE_INTERACTION.minimumY - 0.01, z: 0 }), false);
  assert.equal(isWithinCrownCaveInteraction({ x: Number.NaN, y: 1, z: 0 }), false);
  assert.equal(isWithinCrownCaveInteraction(null), false);
});

test("Crown Cave central landmark remains in the scene graph at every quality tier", async () => {
  const source = await readFile(new URL("../../www/js/jungleLudo/jungleScene3D.js", import.meta.url), "utf8");
  assert.match(source, /const crownGroup = new THREE\.Group\(\)/);
  assert.match(source, /board\.add\(crownGroup\)/);
  assert.match(source, /new THREE\.Mesh\(new THREE\.OctahedronGeometry\(CROWN_CAVE_LAYOUT\.runeRadius/);
  assert.match(source, /const qualityProfile = getSceneQualityProfile\(quality\)/);
  assert.doesNotMatch(source, /crownGroup\.visible\s*=\s*false/);
  for (const tier of ["low", "balanced", "high"]) {
    assert.ok(getSceneQualityProfile(tier).fireflyCount >= 0);
    assert.ok(getSceneQualityProfile(tier).pixelRatioCap > 0);
  }
});

test("Crown Cave pedestal manifest fallback is used for missing asset loads", async () => {
  const missing = new Error("pedestal asset unavailable");
  let fallbackKey = null;
  let reported = null;
  const result = await loadCrownCaveAssetWithFallback(
    "central-pedestal",
    async () => { throw missing; },
    key => { fallbackKey = key; return { kind: key, procedural: true }; },
    error => { reported = error; }
  );
  assert.deepEqual(result, { kind: "pedestal", procedural: true });
  assert.equal(fallbackKey, "pedestal");
  assert.equal(reported, missing);
  await assert.rejects(loadCrownCaveAssetWithFallback("cave-base", async () => "unused", () => "fallback"), RangeError);
  await assert.rejects(loadCrownCaveAssetWithFallback("central-pedestal", async () => "unused", null), /fallback factory is required/);
});
