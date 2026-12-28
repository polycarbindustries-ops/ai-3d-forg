import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {getImageReliefDimensions,isTransparentMaskUseful,validateGlbBinary,normalizeGameAsset} from "../../www/js/procedural/imageReliefGlb.js";

test("image relief preserves aspect ratio within a bounded footprint",()=>{
  const portrait=getImageReliefDimensions(500,1000);
  assert.equal(portrait.width,.675);
  assert.equal(portrait.height,1.35);
  const landscape=getImageReliefDimensions(1600,900);
  assert.ok(landscape.width<=1.35);
  assert.ok(landscape.height<landscape.width);
  assert.throws(()=>getImageReliefDimensions(0,20),/positive/);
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
  view.setUint32(8,20,true);view.setUint32(4,1,true);assert.throws(()=>validateGlbBinary(buffer),/glTF 2.0/);
  view.setUint32(4,2,true);view.setUint32(0,0,true);assert.throws(()=>validateGlbBinary(buffer),/magic/);
});

test("game asset normalization centers X/Z, grounds Y and clamps height to mobile range",()=>{
  const group=new THREE.Group();
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(2,3,1),new THREE.MeshStandardMaterial());
  mesh.position.set(4,2,-3);group.add(mesh);
  const result=normalizeGameAsset(group,{targetHeight:1.35,minHeight:1,maxHeight:1.5});
  assert.equal(result.centered,true);
  assert.equal(result.baseAtZero,true);
  assert.ok(result.height>=1&&result.height<=1.5);
  const box=new THREE.Box3().setFromObject(group),center=box.getCenter(new THREE.Vector3());
  assert.ok(Math.abs(center.x)<1e-5);
  assert.ok(Math.abs(center.z)<1e-5);
  assert.ok(Math.abs(box.min.y)<1e-5);
});

test("normalization rejects empty or flat assets",()=>{
  assert.throws(()=>normalizeGameAsset(new THREE.Group()),/empty/);
  const flat=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial());
  flat.rotation.x=-Math.PI/2;
  flat.updateMatrixWorld(true);
  assert.throws(()=>normalizeGameAsset(flat),/no measurable height/);
});
