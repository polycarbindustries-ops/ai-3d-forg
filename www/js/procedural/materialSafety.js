import * as THREE from "three";

/**
 * Apply a predictable, visible PBR material baseline before GLB export.
 * Existing maps and authored colors are preserved; near-black albedo is lifted
 * to a neutral charcoal so exported meshes are not accidentally invisible.
 */
export function hardenPbrScene(root, { minimumLuminance = 0.035 } = {}) {
  if (!root || typeof root.traverse !== "function") {
    throw new Error("A Three.js scene or group is required.");
  }
  let meshes = 0;
  let repairedMaterials = 0;
  root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    meshes += 1;
    if (typeof node.geometry.computeVertexNormals === "function") {
      node.geometry.computeVertexNormals();
    }
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      if (!material.isMaterial) throw new Error("Mesh contains an invalid material.");
      material.side = THREE.DoubleSide;
      if (material.color && material.color.r + material.color.g + material.color.b < minimumLuminance) {
        material.color.setRGB(0.12, 0.12, 0.12);
        repairedMaterials += 1;
      }
      if ("roughness" in material && !Number.isFinite(material.roughness)) material.roughness = 0.8;
      if ("metalness" in material && !Number.isFinite(material.metalness)) material.metalness = 0;
      material.needsUpdate = true;
    }
  });
  if (!meshes) throw new Error("Cannot export a scene without visible meshes.");
  return { meshes, repairedMaterials, doubleSided: true };
}
