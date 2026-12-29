import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { hardenPbrScene } from "../../www/js/procedural/materialSafety.js";

test("PBR hardening computes normals and enables DoubleSide", () => {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0x6688aa, side: THREE.FrontSide });
  root.add(new THREE.Mesh(geometry, material));
  const result = hardenPbrScene(root);
  assert.equal(result.meshes, 1);
  assert.equal(result.doubleSided, true);
  assert.equal(material.side, THREE.DoubleSide);
  assert.ok(geometry.getAttribute("normal"));
});

test("PBR hardening repairs near-black albedo without discarding maps", () => {
  const root = new THREE.Group();
  const texture = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ color: 0x000000, map: texture });
  root.add(new THREE.Mesh(new THREE.SphereGeometry(1), material));
  const result = hardenPbrScene(root);
  assert.equal(result.repairedMaterials, 1);
  assert.equal(material.map, texture);
  assert.ok(material.color.r > 0);
  assert.equal(material.side, THREE.DoubleSide);
});

test("PBR hardening rejects empty or invalid scenes", () => {
  assert.throws(() => hardenPbrScene(null), /scene or group/);
  assert.throws(() => hardenPbrScene(new THREE.Group()), /without visible meshes/);
});

test("PBR hardening restores safe defaults for non-finite roughness and metalness", () => {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  material.roughness = Number.NaN;
  material.metalness = Number.POSITIVE_INFINITY;
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material));
  const result = hardenPbrScene(root);
  assert.equal(result.meshes, 1);
  assert.equal(material.roughness, 0.8);
  assert.equal(material.metalness, 0);
  assert.equal(material.side, THREE.DoubleSide);
});
