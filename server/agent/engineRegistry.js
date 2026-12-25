
const engines = [
  {
    id: "hunyuan3d-2-shape",
    name: "Hunyuan3D-2",
    provider: "Hugging Face",
    input: ["image"],
    output: ["glb"],
    endpoint: "/api/image-to-3d",
    providerSpace:
      process.env.HF_SPACE || "tencent/Hunyuan3D-2",
    status: "configured",
    available: true,
    textured: false
  },
  {
    id: "hunyuan3d-2.1-textured",
    name: "Hunyuan3D-2.1 Textured",
    provider: "Hugging Face",
    input: ["image"],
    output: ["textured-glb"],
    endpoint: "/api/image-to-3d-textured",
    providerSpace:
      process.env.HF_TEXTURED_SPACE || "tencent/Hunyuan3D-2.1",
    status: "configured",
    available: true,
    textured: true
  },
  {
    id: "text-to-3d",
    name: "Text to 3D",
    provider: "Not configured",
    input: ["text"],
    output: ["glb"],
    endpoint: null,
    status: "not-implemented",
    available: false,
    textured: false
  },
  {
    id: "video-to-3d",
    name: "Video to 3D",
    provider: "Not configured",
    input: ["video"],
    output: ["3d-scene"],
    endpoint: null,
    status: "not-implemented",
    available: false,
    textured: false
  }
];

export function getAllEngines() {
  return engines.map((engine) => ({ ...engine }));
}

export function getAvailableEngines() {
  return engines
    .filter((engine) => engine.available)
    .map((engine) => ({ ...engine }));
}

export function getEngineById(id) {
  const engine = engines.find((item) => item.id === id);
  return engine ? { ...engine } : null;
}

export function getEnginesForInput(inputType) {
  return engines
    .filter(
      (engine) =>
        engine.available && engine.input.includes(inputType)
    )
    .map((engine) => ({ ...engine }));
}
