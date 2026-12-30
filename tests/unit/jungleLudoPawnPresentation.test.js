import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  PAWN_ASSET_MAP,
  PAWN_PRESENTATION_CONTRACT,
  getPawnHomeWorldPosition,
  getPathWorldPosition
} from "../../www/js/jungleLudo/sceneConfig.js";
import { BOARD_CONFIG } from "../../www/js/jungleLudo/boardConfig.js";

const PAWNS = ["lion", "snake", "monkey", "turtle", "fox", "rat"];

function readGlbJson(bytes, name) {
  assert.ok(bytes.length >= 20, name + " GLB must include a JSON chunk");
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, name + " GLB magic must be glTF");
  assert.equal(bytes.readUInt32LE(4), 2, name + " GLB version must be 2");
  assert.equal(bytes.readUInt32LE(8), bytes.length, name + " declared length must match file bytes");
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, name + " first chunk must be JSON");
  assert.ok(jsonLength > 0 && 20 + jsonLength <= bytes.length, name + " JSON chunk must fit inside the GLB");
  return JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength).replace(/[\u0000\u0020]+$/g, ""));
}

test("shared pawn presentation contract keeps unit roots grounded on a stable board anchor", () => {
  assert.equal(PAWN_PRESENTATION_CONTRACT.rootScale, "positive-uniform");
  assert.equal(PAWN_PRESENTATION_CONTRACT.groundContactY, 0);
  assert.equal(PAWN_PRESENTATION_CONTRACT.boardAnchorY, 0.22);
  assert.equal(PAWN_PRESENTATION_CONTRACT.maximumHorizontalPivotOffset, 0.1);
  assert.ok(PAWN_PRESENTATION_CONTRACT.collisionRadius > 0);
});

test("path and home anchors use the shared board surface height", () => {
  assert.equal(getPathWorldPosition(0).y, PAWN_PRESENTATION_CONTRACT.boardAnchorY);
  for (const player of BOARD_CONFIG.players) {
    for (let tokenIndex = 0; tokenIndex < 4; tokenIndex += 1) {
      assert.equal(getPawnHomeWorldPosition(player.id, tokenIndex).y, PAWN_PRESENTATION_CONTRACT.boardAnchorY);
    }
  }
});

test("all six pawn GLBs expose valid glTF metadata, mesh references and normalized roots", async () => {
  for (const name of PAWNS) {
    const mapping = PAWN_ASSET_MAP[name];
    assert.ok(mapping, name + " must have a manifest entry");
    assert.equal(mapping.file, name + ".glb");
    assert.equal(mapping.fallback, name);
    const bytes = await readFile(new URL(`../../assets/jungle-ludo/${mapping.file}`, import.meta.url));
    const gltf = readGlbJson(bytes, name);
    assert.equal(gltf.asset?.version, "2.0");
    assert.ok(Array.isArray(gltf.scenes) && gltf.scenes.length > 0);
    assert.ok(Array.isArray(gltf.nodes) && gltf.nodes.length > 0);
    assert.ok(Array.isArray(gltf.meshes) && gltf.meshes.length > 0);
    const scene = gltf.scenes[gltf.scene ?? 0];
    assert.ok(Array.isArray(scene.nodes) && scene.nodes.length === 1);
    const root = gltf.nodes[scene.nodes[0]];
    assert.equal(root.name, "Jungle Ludo " + name);
    assert.ok(Array.isArray(root.matrix) && root.matrix.length === 16);
    assert.ok(root.matrix.every(Number.isFinite));
    const sx = Math.hypot(root.matrix[0], root.matrix[1], root.matrix[2]);
    const sy = Math.hypot(root.matrix[4], root.matrix[5], root.matrix[6]);
    const sz = Math.hypot(root.matrix[8], root.matrix[9], root.matrix[10]);
    assert.ok(sx > 0 && Math.abs(sx - sy) < 1e-6 && Math.abs(sx - sz) < 1e-6);
    assert.ok(sx > 0 && Number.isFinite(sx), name + " root scale must be finite and positive");
    assert.ok(Math.abs(root.matrix[13] - PAWN_PRESENTATION_CONTRACT.groundContactY) <= 0.001);
    assert.ok(Math.abs(root.matrix[12]) <= PAWN_PRESENTATION_CONTRACT.maximumHorizontalPivotOffset);
    assert.ok(Math.abs(root.matrix[14]) <= PAWN_PRESENTATION_CONTRACT.maximumHorizontalPivotOffset);
    assert.ok(Array.isArray(root.children) && root.children.length >= 5);
    for (const childIndex of root.children) {
      const child = gltf.nodes[childIndex];
      assert.ok(child, name + " child node reference must resolve");
      assert.ok(Number.isInteger(child.mesh), name + " child node must reference a mesh");
      const mesh = gltf.meshes[child.mesh];
      assert.ok(Array.isArray(mesh.primitives) && mesh.primitives.length > 0);
      for (const primitive of mesh.primitives) {
        assert.ok(Number.isInteger(primitive.attributes?.POSITION));
        assert.ok(Number.isInteger(primitive.attributes?.NORMAL));
      }
    }
    assert.ok(Array.isArray(gltf.accessors) && gltf.accessors.length > 0);
    assert.ok(Array.isArray(gltf.buffers) && gltf.buffers.length > 0);\n    assert.equal(gltf.skins?.length ?? 0, 0, name + " is a static mesh until a licensed rig is added");\n    assert.equal(gltf.animations?.length ?? 0, 0, name + " has no imported animation clips");
  }
});
