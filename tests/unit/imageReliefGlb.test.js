import test from "node:test";
import assert from "node:assert/strict";
import {getImageReliefDimensions,isTransparentMaskUseful,validateGlbBinary} from "../../www/js/procedural/imageReliefGlb.js";

test("image relief preserves aspect ratio within a bounded footprint",()=>{
  const portrait=getImageReliefDimensions(500,1000);
  assert.equal(portrait.width,.75);
  assert.equal(portrait.height,1.5);
  const landscape=getImageReliefDimensions(1600,900);
  assert.ok(landscape.width<=1.5);
  assert.ok(landscape.height<landscape.width);
});

test("transparent alpha mask is only trusted inside useful bounds",()=>{
  assert.equal(isTransparentMaskUseful(.3),true);
  assert.equal(isTransparentMaskUseful(.01),false);
  assert.equal(isTransparentMaskUseful(.99),false);
  assert.equal(isTransparentMaskUseful(NaN),false);
});

test("GLB binary validation checks glTF 2.0 magic, version and exact length",()=>{
  const buffer=new ArrayBuffer(20);const view=new DataView(buffer);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,20,true);
  assert.deepEqual(validateGlbBinary(buffer),{valid:true,version:2,bytes:20});
  view.setUint32(8,24,true);assert.throws(()=>validateGlbBinary(buffer),/declared length/);
  view.setUint32(8,20,true);view.setUint32(0,0,true);assert.throws(()=>validateGlbBinary(buffer),/magic/);
});
