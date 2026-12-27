import test from "node:test";
import assert from "node:assert/strict";
import {createViewerFallback} from "../../www/js/viewer/viewerFallback.js";

test("viewer fallback is explicitly marked unavailable",()=>{
  const viewer=createViewerFallback(new Error("WebGL unavailable"));
  assert.equal(viewer.available,false);
  assert.equal(viewer.reason,"WebGL unavailable");
});
test("model load fails with a user-readable reason instead of crashing startup",async()=>{
  const viewer=createViewerFallback(new Error("WebGL unavailable"));
  await assert.rejects(viewer.loadModel("model.glb"),/WebGL unavailable/);
});
test("studio settings remain safely inspectable without a renderer",()=>{
  const viewer=createViewerFallback();
  assert.deepEqual(viewer.applyStudioSettings({background:"dark",scale:1}),{background:"dark",scale:1,modelLoaded:false,available:false});
});
test("camera and interaction controls degrade safely",()=>{
  const viewer=createViewerFallback();
  assert.equal(viewer.resetView(),false);
  assert.equal(viewer.setInteractionEnabled(true),false);
  assert.equal(viewer.dispose(),false);
});
