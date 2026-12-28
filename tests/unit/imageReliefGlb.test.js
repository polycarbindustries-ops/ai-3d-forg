import test from "node:test";
import assert from "node:assert/strict";
import {getImageReliefDimensions,isTransparentMaskUseful} from "../../www/js/procedural/imageReliefGlb.js";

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
