import test from "node:test";
import assert from "node:assert/strict";
import {getViewerQualityProfile} from "../../www/js/viewer/qualityProfile.js";

test("mobile viewport selects low-memory renderer settings",()=>{
  assert.deepEqual(getViewerQualityProfile({deviceMemory:8,viewportWidth:430}),{
    lowMemoryDevice:true,pixelRatioCap:1.25,antialias:false,powerPreference:"low-power",shadowMapSize:512
  });
});

test("low-memory Android device selects reduced renderer settings",()=>{
  const profile=getViewerQualityProfile({deviceMemory:2,viewportWidth:1024});
  assert.equal(profile.lowMemoryDevice,true);
  assert.equal(profile.shadowMapSize,512);
  assert.equal(profile.antialias,false);
});

test("desktop device retains quality profile",()=>{
  const profile=getViewerQualityProfile({deviceMemory:8,viewportWidth:1440});
  assert.equal(profile.lowMemoryDevice,false);
  assert.equal(profile.shadowMapSize,1024);
  assert.equal(profile.antialias,true);
});
