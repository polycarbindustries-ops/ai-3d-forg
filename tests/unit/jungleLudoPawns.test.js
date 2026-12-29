import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { JUNGLE_LUDO_PRESETS, normalizePawnKind } from "../../www/js/procedural/jungleLudoPawns.js";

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
