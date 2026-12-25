
import {
  getAllEngines,
  getEnginesForInput
} from "./engineRegistry.js";

const SUPPORTED_INPUTS = ["image", "text", "video"];

const MAX_ATTEMPTS = 3;

function classifyRecoveryStrategies(inputType, outputStyle) {
  return [
    {
      errorType: "zerogpu-quota",
      action: "switch-engine",
      description:
        "Try another configured engine when GPU quota is exhausted."
    },
    {
      errorType: "timeout",
      action: "retry",
      maxRetries: 1,
      description:
        "Retry once after a temporary timeout."
    },
    {
      errorType: "server-error",
      action: "switch-engine",
      description:
        "Try an alternative configured engine."
    },
    {
      errorType: "invalid-output",
      action: "validate-and-retry",
      maxRetries: 1,
      description:
        "Validate the generated model and retry when appropriate."
    },
    {
      errorType: "all-engines-failed",
      action: "stop-safely",
      description:
        "Stop generation and report the actual failure."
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

export function buildAgentPlan({
  inputType,
  outputStyle = "standard",
  prompt = ""
} = {}) {
  if (!SUPPORTED_INPUTS.includes(inputType)) {
    return {
      success: false,
      status: "invalid-input",
      message: "Input type must be image, text, or video.",
      supportedInputs: SUPPORTED_INPUTS
    };
  }

  if (!["standard", "textured"].includes(outputStyle)) {
    return {
      success: false,
      status: "invalid-output-style",
      message: "Output style must be standard or textured."
    };
  }

  if (typeof prompt !== "string") {
    return {
      success: false,
      status: "invalid-prompt",
      message: "Prompt must be a text string."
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

  let selectedEngine;

  if (inputType === "image" && outputStyle === "textured") {
    selectedEngine =
      availableEngines.find((engine) => engine.textured) ||
      availableEngines[0];
  } else {
    selectedEngine =
      availableEngines.find((engine) => !engine.textured) ||
      availableEngines[0];
  }

  const alternatives = availableEngines
    .filter((engine) => engine.id !== selectedEngine.id)
    .map(createEngineInfo);

  const selected = createEngineInfo(selectedEngine);

  const recoveryStrategies = classifyRecoveryStrategies(
    inputType,
    outputStyle
  );

  return {
    success: true,
    status: "planned",
    brain: {
      name: "TITAN BRAIN",
      version: "1.0.0",
      mode: "autonomous-planning",
      decisionMade: true
    },
    inputType,
    outputStyle,
    promptProvided: Boolean(prompt.trim()),

    selectedEngine: selected,

    alternatives,

    executionPolicy: {
      maxAttempts: MAX_ATTEMPTS,
      allowEngineFallback: alternatives.length > 0,
      requireOutputValidation: true,
      stopWhenAllEnginesFail: true
    },

    recoveryStrategies,

    steps: [
      "Analyze user input",
      "Validate generation settings",
      "Inspect configured engines",
      "Select the best matching engine",
      "Prepare alternative engines",
      "Execute generation request",
      "Validate generated 3D output",
      "Return verified model to the application"
    ],

    learning: {
      enabled: false,
      plannedFeature: "Persistent generation history and outcome-based engine scoring",
      note:
        "Persistent learning will be added in a later phase."
    },

    note:
      "This is an execution plan only. Automatic fallback and live provider quota detection are not implemented yet."
  };
}
