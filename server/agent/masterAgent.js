
import {
  getAllEngines,
  getEnginesForInput
} from "./engineRegistry.js";

const SUPPORTED_INPUTS = ["image", "text", "video"];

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
          : "Text-to-3D is not implemented yet.",
      availableEngines: getAllEngines()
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

  const alternatives = availableEngines.filter(
    (engine) => engine.id !== selectedEngine.id
  );

  return {
    success: true,
    status: "planned",
    inputType,
    promptProvided: Boolean(prompt.trim()),
    selectedEngine: {
      id: selectedEngine.id,
      name: selectedEngine.name,
      endpoint: selectedEngine.endpoint,
      output: selectedEngine.output
    },
    alternatives: alternatives.map((engine) => ({
      id: engine.id,
      name: engine.name,
      endpoint: engine.endpoint
    })),
    steps: [
      "Validate user input",
      "Select configured 3D engine",
      "Submit generation request",
      "Check generated model output",
      "Return model result to the application"
    ],
    note:
      "This is a plan only. Generation has not started. Provider availability and quota must be checked during execution."
  };
}
