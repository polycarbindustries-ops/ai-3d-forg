import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { hardenPbrScene } from "./materialSafety.js";
import { parseTextBlueprint, resolveTextBlueprintOrFallback } from "./blueprintValidation.js";

const SHAPES = [
  { id: "vehicle", words: ["car", "truck", "vehicle", "bus", "van", "tractor"] },
  { id: "house", words: ["house", "home", "building", "cabin", "hut", "villa"] },
  { id: "robot", words: ["robot", "android", "mech", "droid"] },
  { id: "tree", words: ["tree", "plant", "pine", "palm"] },
  { id: "table", words: ["table", "desk", "chair", "furniture", "stool"] },
  { id: "bottle", words: ["bottle", "flask", "vase", "jar"] },
  { id: "spaceship", words: ["spaceship", "rocket", "ship", "aircraft", "plane"] }
];

export function classifyProceduralPrompt(prompt) {
  const normalized = typeof prompt === "string" ? prompt.toLowerCase().slice(0, 300) : "";
  const match = SHAPES.find(shape => shape.words.some(word => new RegExp(`\\b${word}\\b`).test(normalized)));
  return match?.id || "abstract";
}

function makeMaterial(style, color, quality) {
  const cartoon = style === "Cartoon";
  const lowPoly = style === "Low Poly";
  return new THREE.MeshStandardMaterial({
    color,
    roughness: cartoon || lowPoly ? 0.82 : 0.38,
    metalness: cartoon || lowPoly ? 0.02 : 0.28,
    flatShading: lowPoly || quality === "Draft"
  });
}

export async function createProceduralGlb(prompt, style = "Realistic", quality = "Standard", shapeOverride = null) {
  const blueprint = parseTextBlueprint({ schemaVersion: 1, mode: "text", prompt: typeof prompt === "string" ? prompt.trim().slice(0, 300) : "", shape: shapeOverride || classifyProceduralPrompt(prompt), style, quality });
  const text = blueprint.prompt;
  style = blueprint.style;
  quality = blueprint.quality;
  const shape = blueprint.shape;
  const palette = style === "Cartoon"
    ? [0x16a6ff, 0xffb52e, 0x31c48d, 0xff6688]
    : style === "Low Poly"
      ? [0x5685a8, 0xe0a34a, 0x6eaa85, 0x9b8acb]
      : [0x8294a8, 0xb7c4d0, 0x596b7d, 0xd1a56c];
  const materials = palette.map(color => makeMaterial(style, color, quality));
  const group = new THREE.Group();
  group.name = `TITAN Offline ${shape} Model`;
  const add = (geometry, material, position, scale, rotation) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (mat, pos, scale) => add(new THREE.BoxGeometry(1, 1, 1), mat, pos, scale);
  const cylinder = (mat, pos, radiusTop, radiusBottom, height, radial = 16, rotation = [0,0,0]) =>
    add(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial), mat, pos, null, rotation);
  const sphere = (mat, pos, scale = [1,1,1]) => add(new THREE.SphereGeometry(0.5, quality === "Draft" ? 10 : 20, quality === "Draft" ? 8 : 14), mat, pos, scale);
  const cone = (mat, pos, radius, height, radial = 4, rotation = [0,0,0]) =>
    add(new THREE.ConeGeometry(radius, height, radial), mat, pos, null, rotation);

  if (shape === "vehicle") {
    box(materials[0], [0,0.15,0], [2.8,0.65,1.25]);
    box(materials[1], [-0.15,0.68,0], [1.35,0.72,1.05]);
    for (const x of [-0.9,0.9]) for (const z of [-0.68,0.68])
      cylinder(materials[2], [x,-0.3,z], 0.34,0.34,0.18,20,[Math.PI/2,0,0]);
    box(materials[3], [1.35,0.28,0], [0.12,0.2,0.82]);
  } else if (shape === "house") {
    box(materials[0], [0,0,0], [2.3,1.7,1.8]);
    cone(materials[1], [0,1.35,0], 1.65,1.25,4,[0,Math.PI/4,0]);
    box(materials[2], [0,-0.45,0.92], [0.48,0.9,0.08]);
    for (const x of [-0.65,0.65]) box(materials[3], [x,0.25,0.93], [0.38,0.42,0.06]);
  } else if (shape === "robot") {
    box(materials[0], [0,0.25,0], [0.95,1.15,0.55]);
    sphere(materials[1], [0,1.12,0], [0.82,0.72,0.7]);
    for (const x of [-0.72,0.72]) {
      cylinder(materials[2], [x,0.2,0], 0.16,0.16,0.9,12,[0,0,Math.PI/2]);
      sphere(materials[3], [x*1.45,-0.35,0], [0.38,0.38,0.38]);
    }
    for (const x of [-0.28,0.28]) {
      box(materials[2], [x,-0.75,0], [0.25,0.8,0.3]);
      box(materials[1], [x,-1.18,0.12], [0.42,0.18,0.58]);
    }
    for (const x of [-0.2,0.2]) sphere(materials[3], [x,1.18,0.31], [0.12,0.12,0.08]);
  } else if (shape === "tree") {
    cylinder(materials[1], [0,-0.2,0], 0.2,0.28,1.5,12);
    cone(materials[0], [0,0.8,0], 0.9,1.5,quality === "Draft" ? 6 : 12);
    cone(materials[2], [0,1.45,0], 0.68,1.2,quality === "Draft" ? 6 : 12);
    sphere(materials[3], [0,1.95,0], [0.5,0.5,0.5]);
  } else if (shape === "table") {
    box(materials[0], [0,0.45,0], [2.2,0.18,1.25]);
    for (const x of [-0.9,0.9]) for (const z of [-0.48,0.48])
      box(materials[1], [x,-0.35,z], [0.14,1.4,0.14]);
  } else if (shape === "bottle") {
    cylinder(materials[0], [0,-0.15,0], 0.48,0.48,1.2,24);
    cylinder(materials[1], [0,0.62,0], 0.25,0.35,0.42,20);
    cylinder(materials[2], [0,0.92,0], 0.24,0.24,0.18,20);
    sphere(materials[3], [0,-0.78,0], [0.46,0.18,0.46]);
  } else if (shape === "spaceship") {
    cylinder(materials[0], [0,0,0], 0.22,0.72,2.1,24,[Math.PI/2,0,0]);
    cone(materials[1], [0,1.2,0], 0.72,0.8,24);
    for (const side of [-1,1]) {
      box(materials[2], [side*0.82,-0.45,0], [1.05,0.12,0.75]);
      sphere(materials[3], [side*0.28,-0.55,0], [0.2,0.2,0.2]);
    }
  } else {
    sphere(materials[0], [0,0,0], [1.2,1.2,1.2]);
    const ring = add(new THREE.TorusGeometry(1.05,0.09,10,48), materials[1], [0,0,0], null, [Math.PI/2.8,0,0.35]);
    ring.name = "Orbit ring";
    for (let i=0;i<5;i++) {
      const angle = i * Math.PI * 2 / 5;
      cone(materials[i%2+2], [Math.cos(angle)*1.25,Math.sin(angle)*1.25,0], 0.22,0.62,5,[0,0,-angle]);
    }
  }

  const materialAudit = hardenPbrScene(group);
  const exporter = new GLTFExporter();
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(group, resolve, reject, { binary: true, onlyVisible: true });
  });
  const blob = new Blob([arrayBuffer], { type: "model/gltf-binary" });
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,36) || "titan-model";
  return { blob, url: URL.createObjectURL(blob), filename: `${slug}-offline-procedural.glb`, shape, stats: { meshes: materialAudit.meshes, doubleSided: materialAudit.doubleSided, repairedMaterials: materialAudit.repairedMaterials, method: "offline-procedural" } };
}

/**
 * Convert a validated free-tier provider blueprint to a local GLB. Any malformed,
 * incomplete or non-allowlisted response falls back to deterministic local
 * Three.js geometry; no provider request is made by this function.
 */
export async function createProceduralGlbWithProviderFallback(providerResponse, provider, fallbackPrompt, style = "Realistic", quality = "Standard") {
  const fallbackBlueprint = {
    schemaVersion: 1,
    mode: "text",
    prompt: typeof fallbackPrompt === "string" ? fallbackPrompt.trim().slice(0, 300) : "",
    shape: classifyProceduralPrompt(fallbackPrompt),
    style,
    quality
  };
  const resolved = resolveTextBlueprintOrFallback(providerResponse, provider, fallbackBlueprint);
  const model = await createProceduralGlb(
    resolved.blueprint.prompt,
    resolved.blueprint.style,
    resolved.blueprint.quality,
    resolved.blueprint.shape
  );
  return {
    ...model,
    stats: {
      ...model.stats,
      provider: resolved.provider,
      providerFallback: resolved.fallbackUsed,
      fallbackReason: resolved.fallbackReason,
      method: resolved.fallbackUsed ? "offline-procedural-fallback" : "offline-procedural-provider-blueprint"
    }
  };
}
