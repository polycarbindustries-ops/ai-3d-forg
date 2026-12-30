import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { JUNGLE_LUDO_PRESETS, normalizePawnKind } from "../../www/js/procedural/jungleLudoPawns.js";
import { PAWN_ASSET_MAP } from "../../www/js/jungleLudo/sceneConfig.js";

test("all six Jungle Ludo animal presets are registered",()=>{
  assert.deepEqual([...JUNGLE_LUDO_PRESETS],["lion","snake","monkey","turtle","fox","rat"]);
});
test("pawn preset normalization rejects unknown values",()=>{
  assert.equal(normalizePawnKind("Lion"),"lion");
  assert.equal(normalizePawnKind(" turtle "),"turtle");
  assert.equal(normalizePawnKind("dragon"),null);
  assert.equal(normalizePawnKind(null),null);
});

import { createJunglePawnGlb } from "../../www/js/procedural/jungleLudoPawns.js";

// GLTFExporter uses the browser FileReader API; provide the minimal Node test shim.
if(typeof globalThis.FileReader==="undefined"){
  globalThis.FileReader=class {
    async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();queueMicrotask(()=>{this.onloadend?.({target:this});this.onload?.({target:this});});}
  };
}

test("each animal exports a binary GLB with centered base metadata",async()=>{
  for(const animal of JUNGLE_LUDO_PRESETS){
    const result=await createJunglePawnGlb(animal,"Draft");
    const bytes=new Uint8Array(await result.blob.arrayBuffer());
    assert.equal(new TextDecoder().decode(bytes.slice(0,4)),"glTF");
    assert.ok(bytes.length>1000);
    assert.equal(result.stats.centered,true);
    assert.equal(result.stats.baseAtZero,true);
    assert.ok(result.stats.meshes>=5);
    URL.revokeObjectURL(result.url);
  }
});
test("unknown animal cannot create a model",async()=>{
  await assert.rejects(()=>createJunglePawnGlb("dragon"),/Choose lion/);
});

test("six shipped Jungle Ludo pawn GLBs exist and have valid binary headers", async () => {
  const ids = ["lion", "snake", "monkey", "turtle", "fox", "rat"];
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const bytes = await readFile(new URL(`../../assets/jungle-ludo/${id}.glb`, import.meta.url));
    assert.ok(bytes.length > 1000, `${id} GLB should not be empty`);
    assert.equal(bytes.toString("ascii", 0, 4), "glTF");
    assert.equal(bytes.readUInt32LE(4), 2, `${id} should use GLB version 2`);
    assert.equal(bytes.readUInt32LE(8), bytes.length, `${id} declared GLB length should match file size`);
  }
});

const SHIPPED_JUNGLE_LUDO_GLBS = [
  ...["lion", "snake", "monkey", "turtle", "fox", "rat"].map(name => ({
    name,
    path: `../../assets/jungle-ludo/${name}.glb`,
    budget: 256 * 1024,
    kind: "pawn"
  })),
  ...["jungle_tree", "wooden_dice", "pedestal"].map(name => ({
    name,
    path: `../../assets/jungle-ludo/${name}.glb`,
    budget: 256 * 1024,
    kind: "environment"
  }))
];

test("all nine shipped Jungle Ludo GLBs pass mobile size and binary integrity budgets", async () => {
  let totalBytes = 0;
  for (const asset of SHIPPED_JUNGLE_LUDO_GLBS) {
    const bytes = await readFile(new URL(asset.path, import.meta.url));
    assert.ok(bytes.length > 0, `${asset.name} GLB must be non-empty`);
    assert.ok(bytes.length <= asset.budget,
      `${asset.name} GLB must stay within the ${asset.budget}-byte mobile budget (got ${bytes.length})`);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${asset.name} must have the glTF binary magic header`);
    assert.equal(bytes.readUInt32LE(4), 2, `${asset.name} must use GLB version 2`);
    assert.equal(bytes.readUInt32LE(8), bytes.length,
      `${asset.name} declared GLB length must match the actual file size`);
    totalBytes += bytes.length;
  }
  assert.equal(SHIPPED_JUNGLE_LUDO_GLBS.length, 9);
  assert.ok(totalBytes <= 1024 * 1024,
    `all nine GLBs should stay within the 1 MiB combined mobile asset budget (got ${totalBytes})`);
});

test("Jungle Ludo environment prop GLBs stay within their dedicated mobile budget", async () => {
  const props = SHIPPED_JUNGLE_LUDO_GLBS.filter(asset => asset.kind === "environment");
  assert.deepEqual(props.map(asset => asset.name), ["jungle_tree", "wooden_dice", "pedestal"]);
  for (const asset of props) {
    const bytes = await readFile(new URL(asset.path, import.meta.url));
    assert.ok(bytes.length <= 256 * 1024,
      `${asset.name} environment prop must stay within 256 KiB (got ${bytes.length})`);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67);
    assert.equal(bytes.readUInt32LE(8), bytes.length);
  }
});


function readPawnGlbDocument(bytes, name) {
  assert.ok(bytes.length >= 20, name + " GLB must include a JSON chunk header");
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, name + " GLB magic must be glTF");
  assert.equal(bytes.readUInt32LE(4), 2, name + " GLB version must be 2");
  assert.equal(bytes.readUInt32LE(8), bytes.length, name + " declared length must match the file");
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, name + " first chunk must be JSON");
  assert.ok(jsonLength > 0 && 20 + jsonLength <= bytes.length, name + " JSON chunk must be in bounds");
  return JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength).replace(/[\\u0000\\u0020]+$/g, ""));
}

async function assertPawnManifestAndPivot(name) {
  const mapping = PAWN_ASSET_MAP[name];
  assert.ok(mapping, name + " must be registered in the pawn asset manifest");
  assert.equal(mapping.file, name + ".glb");
  assert.equal(mapping.fallback, name);
  const bytes = await readFile(new URL(`../../assets/jungle-ludo/${mapping.file}`, import.meta.url));
  const document = readPawnGlbDocument(bytes, name);
  assert.equal(document.asset?.version, "2.0");
  assert.ok(Array.isArray(document.scenes) && document.scenes.length > 0);
  const scene = document.scenes[document.scene ?? 0];
  assert.ok(Array.isArray(scene.nodes) && scene.nodes.length === 1);
  const root = document.nodes[scene.nodes[0]];
  assert.equal(root.name, "Jungle Ludo " + name);
  assert.ok(Array.isArray(root.matrix) && root.matrix.length === 16);
  assert.ok(Math.abs(root.matrix[12]) <= 0.1, name + " horizontal X pivot offset must stay within 0.1 units");
  assert.ok(Math.abs(root.matrix[13]) <= 0.001, name + " pivot must remain grounded at Y=0");
  assert.ok(Math.abs(root.matrix[14]) <= 0.1, name + " horizontal Z pivot offset must stay within 0.1 units");
  const sx = Math.hypot(root.matrix[0], root.matrix[1], root.matrix[2]);
  const sy = Math.hypot(root.matrix[4], root.matrix[5], root.matrix[6]);
  const sz = Math.hypot(root.matrix[8], root.matrix[9], root.matrix[10]);
  assert.ok(sx > 0 && Math.abs(sx - sy) < 1e-6 && Math.abs(sx - sz) < 1e-6,
    name + " root scale must be positive and uniform");
  assert.ok(Array.isArray(root.children) && root.children.length >= 5,
    name + " root must retain the expected pawn mesh hierarchy");
}

test("jl-031 lion GLB manifest and grounded centered pivot convention", async () => {
  await assertPawnManifestAndPivot("lion");
});
test("jl-032 snake GLB manifest and grounded centered pivot convention", async () => {
  await assertPawnManifestAndPivot("snake");
});
test("jl-033 monkey GLB manifest and grounded centered pivot convention", async () => {
  await assertPawnManifestAndPivot("monkey");
});
test("jl-034 turtle GLB manifest and grounded centered pivot convention", async () => {
  await assertPawnManifestAndPivot("turtle");
});
test("jl-035 fox GLB manifest and grounded centered pivot convention", async () => {
  await assertPawnManifestAndPivot("fox");
});
test("jl-036 rat GLB manifest and grounded centered pivot convention", async () => {
  await assertPawnManifestAndPivot("rat");
});
