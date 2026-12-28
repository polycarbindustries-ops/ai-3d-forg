import test from "node:test";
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
