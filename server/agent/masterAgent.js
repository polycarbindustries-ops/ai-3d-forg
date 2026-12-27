import { recordAdvisory } from "../ai/advisory.js";

import {
  getAllEngines,
  getEnginesForInput
} from "./engineRegistry.js";

import {
  researchObject
} from "./researchAgent.js";

const BRAIN_VERSION = "2.2.0";

const SUPPORTED_INPUTS = ["image", "text", "video"];
const SUPPORTED_OUTPUT_STYLES = ["standard", "textured"];

const MAX_ATTEMPTS = 3;

const OBJECT_CATEGORIES = [
  {
    id: "vehicle",
    keywords: [
      "car", "vehicle", "truck", "bus",
      "bike", "motorcycle", "scooter",
      "automobile"
    ],
    parts: [
      "main body", "wheels", "windows",
      "lights", "doors", "details"
    ]
  },
  {
    id: "character",
    keywords: [
      "human", "person", "man", "woman",
      "boy", "girl", "character", "robot"
    ],
    parts: [
      "head", "body", "arms", "legs",
      "facial details", "clothing"
    ]
  },
  {
    id: "animal",
    keywords: [
      "animal", "dog", "cat", "lion",
      "tiger", "horse", "bird", "elephant"
    ],
    parts: [
      "head", "body", "legs",
      "tail", "eyes", "surface details"
    ]
  },
  {
    id: "building",
    keywords: [
      "building", "house", "home",
      "tower", "temple", "office",
      "architecture"
    ],
    parts: [
      "main structure", "walls", "roof",
      "doors", "windows", "architectural details"
    ]
  },
  {
    id: "furniture",
    keywords: [
      "chair", "table", "sofa",
      "bed", "desk", "cabinet", "furniture"
    ],
    parts: [
      "main structure", "support parts",
      "surface", "joints", "design details"
    ]
  },
  {
    id: "product",
    keywords: [
      "bottle", "phone", "laptop",
      "machine", "tool", "product",
      "device", "pump"
    ],
    parts: [
      "main body", "components",
      "surface details", "controls",
      "design features"
    ]
  }
];

function classifyObject(prompt = "") {
  const normalized = prompt.toLowerCase();

  for (const category of OBJECT_CATEGORIES) {
    const matched = category.keywords.some((keyword) =>
      normalized.includes(keyword)
    );

    if (matched) {
      return {
        category: category.id,
        confidence: "keyword-match",
        suggestedParts: [...category.parts]
      };
    }
  }

  return {
    category: "general-object",
    confidence: "unknown",
    suggestedParts: [
      "main shape",
      "major components",
      "surface details"
    ]
  };
}

function analyzePrompt(prompt = "") {
  const normalized = prompt.toLowerCase();

  const detailLevel =
    /detailed|realistic|high quality|professional|accurate|complex/
      .test(normalized)
      ? "high"
      : "standard";

  const textureRequired =
    /texture|textured|color|material|paint|realistic surface/
      .test(normalized);

  return {
    provided: Boolean(prompt.trim()),
    detailLevel,
    textureRequired,
    originalPrompt: prompt.trim()
  };
}

function createDesignBlueprint(
  objectAnalysis,
  promptAnalysis,
  outputStyle
) {
  return {
    objectCategory: objectAnalysis.category,
    suggestedParts: objectAnalysis.suggestedParts,

    geometryPlan: {
      mainShape: "Identify and construct the primary 3D form",
      components: "Create major parts as separate geometry where supported",
      proportions: "Preserve reference proportions",
      topology: "Prefer clean and usable mesh topology"
    },

    materialPlan: {
      required:
        outputStyle === "textured" ||
        promptAnalysis.textureRequired,

      suggested: [
        "Base color",
        "Surface material",
        "Roughness",
        "Metallic properties where appropriate"
      ]
    },

    qualityTargets: [
      "Valid GLB structure",
      "Visible model geometry",
      "Reasonable proportions",
      "Material compatibility",
      "Texture availability when required"
    ],

    detailLevel: promptAnalysis.detailLevel
  };
}

function classifyRecoveryStrategies() {
  return [
    {
      errorType: "zerogpu-quota",
      action: "switch-engine",
      description: "Try another configured engine when GPU quota is exhausted."
    },
    {
      errorType: "timeout",
      action: "retry",
      maxRetries: 1,
      description: "Retry once after a temporary timeout."
    },
    {
      errorType: "server-error",
      action: "evaluate-alternative",
      description: "Check whether another compatible engine can be used."
    },
    {
      errorType: "invalid-output",
      action: "validate-and-retry",
      maxRetries: 1,
      description: "Inspect invalid output and retry when appropriate."
    },
    {
      errorType: "all-engines-failed",
      action: "stop-safely",
      description: "Stop generation and report the actual failure."
    }
  ];
}

function createEngineInfo(engine) {
  return {
    id: engine.id,
    name: engine.name,
    endpoint: engine.endpoint,
    output: engine.output,
    textured: Boolean(engine.textured)
  };
}

function selectBestEngine(engines, outputStyle) {
  if (outputStyle === "textured") {
    return (
      engines.find((engine) => engine.textured) ||
      engines[0]
    );
  }

  return (
    engines.find((engine) => !engine.textured) ||
    engines[0]
  );
}

export async function buildAgentPlan({
  inputType,
  outputStyle = "standard",
  prompt = ""
} = {}, { research: researchProvider = researchObject } = {}) {
  if (!SUPPORTED_INPUTS.includes(inputType)) {
    return {
      success: false,
      status: "invalid-input",
      message: "Input type must be image, text, or video.",
      supportedInputs: SUPPORTED_INPUTS
    };
  }

  if (!SUPPORTED_OUTPUT_STYLES.includes(outputStyle)) {
    return {
      success: false,
      status: "invalid-output-style",
      message: "Output style must be standard or textured."
    };
  }

  if (typeof prompt !== "string" || !prompt.trim() || prompt.trim().length > 4000) {
    return {
      success: false,
      status: "invalid-prompt",
      message: "Prompt must contain between 1 and 4000 non-whitespace characters."
    };
  }

  const allEngines = getAllEngines();
  const availableEngines = getEnginesForInput(inputType);

  if (availableEngines.length === 0) {
    return {
      success: false,
      status: "engine-unavailable",
      inputType,
      selectedEngine: null,
      alternatives: [],
      message:
        inputType === "video"
          ? "Video-to-3D is not implemented yet."
          : inputType === "text"
            ? "Text-to-3D is not implemented yet."
            : "No configured engine is available.",
      availableEngines: allEngines
    };
  }

  const objectAnalysis = classifyObject(prompt);
  const promptAnalysis = analyzePrompt(prompt);

  const designBlueprint = createDesignBlueprint(
    objectAnalysis,
    promptAnalysis,
    outputStyle
  );

  const selectedEngine = selectBestEngine(
    availableEngines,
    outputStyle
  );

  const alternatives = availableEngines
    .filter((engine) => engine.id !== selectedEngine.id)
    .map(createEngineInfo);

  const selected = createEngineInfo(selectedEngine);

  // External research is non-blocking and advisory-only. The plan is never delayed
  // or modified by a remote suggestion; completion is recorded as a review item.
  const research = {
    status: prompt.trim() ? "pending" : "skipped",
    query: prompt.trim().slice(0, 200),
    summary: "",
    sources: [],
    provider: "Wikipedia",
    note: "External research runs asynchronously as advisory context only."
  };
  if (prompt.trim()) {
    void Promise.resolve().then(() => researchProvider(prompt)).then(result => {
      recordAdvisory({
        source: "wikipedia-research",
        severity: result.status === "unavailable" ? "warning" : "info",
        code: "ASYNC_RESEARCH_" + String(result.status || "completed").toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
        title: "Asynchronous research " + String(result.status || "completed"),
        message: "External research completed in the background. Its result is supporting context only and does not change the approved plan.",
        suggestion: "Review source titles and original references independently before relying on research claims."
      });
    }).catch(() => {
      recordAdvisory({
        source: "wikipedia-research",
        severity: "warning",
        code: "ASYNC_RESEARCH_UNAVAILABLE",
        title: "Research provider unavailable",
        message: "The background research request could not be completed. The agent plan remains unchanged.",
        suggestion: "Continue with the current plan or perform manual source review."
      });
    });
  }
  designBlueprint.researchInsights = {
    status: research.status,
    query: research.query,
    provider: research.provider || "Wikipedia",
    sourceCount: Array.isArray(research.sources)
      ? research.sources.length
      : 0,
    sourceTitles: Array.isArray(research.sources)
      ? research.sources.map((source) => source.title)
      : [],
    summary: String(research.summary || "").slice(0, 3000)
  };
  return {
    success: true,
    status: "planned",

    brain: {
      name: "TITAN BRAIN",
      version: BRAIN_VERSION,
      mode: "intelligent-planning-with-research",
      decisionMade: true,
      capabilities: [
        "prompt-analysis",
        "object-classification",
        "design-blueprint",
        "engine-selection",
        "recovery-planning",
        "online-research",
"research-informed-planning",
"detailed-research-summary"
]
    },

    inputType,
    outputStyle,

    promptAnalysis,
    objectAnalysis,
    designBlueprint,

    selectedEngine: selected,
    alternatives,

    executionPolicy: {
      maxAttempts: MAX_ATTEMPTS,
      allowEngineFallback: alternatives.length > 0,
      requireOutputValidation: true,
      stopWhenAllEnginesFail: true
    },

    recoveryStrategies: classifyRecoveryStrategies(),

    research: {
      enabled: true,
      ...research
    },

    learning: {
      enabled: false,
      status: "planned",
      plannedFeature:
        "Persistent generation history and outcome-based engine scoring"
    },

    steps: [
      "Analyze user input",
      "Understand the requested object",
      "Classify the object category",
      "Search online reference information",
      "Prepare the 3D design blueprint",
      "Analyze geometry and material requirements",
      "Inspect configured engines",
      "Select the best matching engine",
      "Prepare alternative engines",
      "Execute generation request",
      "Validate generated 3D output",
      "Return the result to the application"
    ],

    note:
      "TITAN BRAIN 2.2 combines rule-based planning with Wikipedia research. Actual generation, fallback execution and model validation are handled by separate backend modules."
  };
}

export function getAgentPlanHttpStatus(plan) {
  if (!plan || typeof plan !== "object") return 400;
  if (["invalid-input", "invalid-output-style", "invalid-prompt"].includes(plan.status)) return 400;
  if (plan.status === "engine-unavailable") return 503;
  return plan.success === false ? 422 : 200;
}
