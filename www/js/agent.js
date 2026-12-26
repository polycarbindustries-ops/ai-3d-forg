
import { titanApi } from "./apiClient.js";
import { renderAgentBlueprint } from "./agentBlueprint.js";
import { prepareImageFor3D } from "./imageOptimizer.js";

const agentState = {
  inputType: "image",
  outputStyle: "standard",
  busy: false,
  plan: null,
  imageFile: null
};

function createAgentUI() {
  if (document.getElementById("agentPanel")) return;

  const panel = document.createElement("section");
  panel.id = "agentPanel";
  panel.className = "card studio-panel";

  panel.innerHTML = `
    <div class="panel-header">
  <h3>AI Agent Studio</h3>
  <div style="display:flex; align-items:center; gap:10px;">
    <button
      type="button"
      id="agentRefreshBtn"
      style="padding:8px 12px; border-radius:8px; cursor:pointer;"
    >
      ↻ REFRESH
    </button>
    <span class="chip-info">Master Agent</span>
  </div>
</div>

    <p class="status-text">
      Describe your 3D creation. The Master Agent will select an engine.
    </p>

    <div class="control-group">
      <span class="field-label">Input Type</span>
      <div class="option-grid">
        <button type="button" class="option-btn active" data-agent-type="image">Image</button>
        <button type="button" class="option-btn" data-agent-type="text">Text</button>
        <button type="button" class="option-btn" data-agent-type="video">Video</button>
      </div>
    </div>

    <label class="field-label" for="agentPrompt">
      Describe your 3D creation
    </label>

    <textarea
      id="agentPrompt"
      class="prompt-input"
      rows="3"
      maxlength="1000"
      placeholder="Example: Create a realistic detailed 3D lion"
    ></textarea>

    <div class="control-group">
      <span class="field-label">Output Style</span>
      <div class="option-grid two-col">
        <button type="button" class="option-btn active" data-agent-style="standard">Standard</button>
        <button type="button" class="option-btn" data-agent-style="textured">Textured</button>
      </div>
    </div>

    <div class="control-group">
      <label class="field-label" for="agentImage">
        Upload Image (PNG, JPG or WEBP)
      </label>
      <input
        type="file"
        id="agentImage"
        accept="image/png,image/jpeg,image/webp"
      />
      <p id="agentImageStatus" class="status-text">
        No image selected.
      </p>
      <label class="field-label" for="agentOptimizationMode">Compute profile</label>
      <select id="agentOptimizationMode" class="compute-select">
        <option value="balanced" selected>Balanced · up to 1536 px</option>
        <option value="lightweight">Lightweight · up to 1024 px</option>
        <option value="original">Original · no resizing</option>
      </select>
      <p id="agentOptimizationStatus" class="field-hint">Local image optimization can reduce upload size. Original is always preserved when optimization is unavailable or would increase file size.</p>
    </div>

    <button
      type="button"
      id="agentPlanBtn"
      class="primary-action-btn"
    >
      CREATE AI PLAN
    </button>

    <button
      type="button"
      id="agentGenerateBtn"
      class="primary-action-btn"
      disabled
    >
      GENERATE 3D MODEL
    </button>

    <div id="agentResult" class="status-text" aria-live="polite">
      Agent ready.
    </div>

    <div id="agentBlueprintReport" class="status-text" aria-live="polite"></div>
    <div id="agentResearchReport" class="status-text" aria-live="polite"></div>
  `;

  const main = document.querySelector(".main-content");
  const hero = main?.querySelector(".hero");

  if (main && hero) {
    hero.insertAdjacentElement("afterend", panel);
  } else if (main) {
    main.prepend(panel);
  }

  setupAgentEvents();
}

function setupAgentEvents() {
  const panel = document.getElementById("agentPanel");
  if (!panel) return;
  document
    .getElementById("agentRefreshBtn")
    ?.addEventListener("click", () => {
      window.location.reload();
    });
  panel.querySelectorAll("[data-agent-type]").forEach((button) => {
    button.addEventListener("click", () => {
      agentState.inputType = button.dataset.agentType;
      resetAgentPlan();

      panel.querySelectorAll("[data-agent-type]").forEach((item) => {
        item.classList.toggle("active", item === button);
      });
    });
  });

  panel.querySelectorAll("[data-agent-style]").forEach((button) => {
    button.addEventListener("click", () => {
      agentState.outputStyle = button.dataset.agentStyle;
      resetAgentPlan();

      panel.querySelectorAll("[data-agent-style]").forEach((item) => {
        item.classList.toggle("active", item === button);
      });
    });
  });

  document
    .getElementById("agentImage")
    ?.addEventListener("change", handleAgentImage);

  document
    .getElementById("agentPlanBtn")
    ?.addEventListener("click", createAgentPlan);

  document
    .getElementById("agentGenerateBtn")
    ?.addEventListener("click", generateAgentModel);
}

function resetAgentPlan() {
  agentState.plan = null;

  const generateButton = document.getElementById("agentGenerateBtn");
  if (generateButton) generateButton.disabled = true;

  const blueprintReport = document.getElementById("agentBlueprintReport");
  if (blueprintReport) blueprintReport.innerHTML = "";

  const researchReport = document.getElementById("agentResearchReport");
  if (researchReport) researchReport.innerHTML = "";
}

function handleAgentImage(event) {
  const file = event.target.files?.[0];
  const status = document.getElementById("agentImageStatus");

  agentState.imageFile = null;
  resetAgentPlan();

  if (!file) {
    status.textContent = "No image selected.";
    return;
  }

  const allowedTypes = [
    "image/png",
    "image/jpeg",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    status.textContent = "Please select a PNG, JPG or WEBP image.";
    event.target.value = "";
    return;
  }

  if (file.size > 7 * 1024 * 1024) {
    status.textContent = "Image must be 7 MB or smaller.";
    event.target.value = "";
    return;
  }

  agentState.imageFile = file;
  status.textContent = `Selected: ${file.name}`;
}

function renderResearchReport(research) {
  const container = document.getElementById("agentResearchReport");
  if (!container) return;
  if (!research || typeof research !== "object") {
    container.innerHTML = "";
    return;
  }

  const sources = Array.isArray(research.sources) ? research.sources.slice(0, 9) : [];
  const statusLabel = research.status === "completed" ? "Research available" :
    research.status === "unavailable" ? "Research temporarily unavailable" : "No matching references";

  const sourceHTML = sources.map((source) => {
    const title = escapeAgentText(source.title || "Untitled source");
    const snippet = escapeAgentText(source.snippet || "");
    const sourceName = escapeAgentText(source.sourceName || "Research source");
    const publishedAt = escapeAgentText(source.publishedAt || "");
    let safeLink = "";
    try {
      const parsed = new URL(source.url);
      const allowedHosts = ["doi.org", "europepmc.org", "arxiv.org"];
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password &&
          !parsed.port && allowedHosts.some(host => parsed.hostname === host || parsed.hostname.endsWith("." + host))) {
        safeLink = parsed.href;
      }
    } catch { safeLink = ""; }

    return '<article class="agent-research-source">' +
      '<p><strong>' + title + '</strong></p>' +
      '<p>' + sourceName + (publishedAt ? " · " + publishedAt : "") + '</p>' +
      (snippet ? '<p>' + snippet + '</p>' : '') +
      (safeLink ? '<p><a href="' + escapeAgentText(safeLink) + '" target="_blank" rel="noopener noreferrer">Open original source</a></p>' : '') +
      '</article>';
  }).join("");

  const checks = Array.isArray(research.sourceChecks) ? research.sourceChecks : [];
  const checksHTML = checks.length
    ? '<p>Sources checked: ' + checks.map(check => escapeAgentText(check.sourceName)).join(", ") + '</p>'
    : '';

  container.innerHTML =
    '<details class="agent-research-disclosure">' +
      '<summary><span><strong>Research &amp; Sources</strong> · ' + escapeAgentText(statusLabel) + '</span>' +
      '<span class="agent-research-count">' + sources.length + ' references</span></summary>' +
      '<section class="agent-research-panel">' +
        '<p><strong>Search:</strong> ' + escapeAgentText(research.query || "Not available") + '</p>' +
        '<p>' + escapeAgentText(research.summary || "No research summary available.") + '</p>' +
        checksHTML +
        '<div class="agent-research-sources"><h4>Original references</h4>' +
          (sourceHTML || '<p>No publication references were returned.</p>') +
        '</div>' +
        '<p class="field-hint">These results help discover relevant publications. Check the original sources before relying on a claim.</p>' +
      '</section>' +
    '</details>';
}
async function createAgentPlan() {
  if (agentState.busy) return;

  const prompt = document.getElementById("agentPrompt")?.value.trim();
  const result = document.getElementById("agentResult");
  const button = document.getElementById("agentPlanBtn");

  if (!prompt) {
    result.textContent = "Please describe your 3D creation first.";
    return;
  }

  agentState.busy = true;
  button.disabled = true;
  button.textContent = "CREATING PLAN...";
  resetAgentPlan();

  result.textContent = "Connecting to TITAN BRAIN...";

  try {
    const response = await titanApi.request("/api/agent/plan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        inputType: agentState.inputType,
        outputStyle: agentState.outputStyle,
        prompt
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      result.textContent =
        data.message || "The requested engine is not available yet.";
      return;
    }

    agentState.plan = data;

    const generateButton = document.getElementById("agentGenerateBtn");

    if (generateButton) {
      generateButton.disabled = agentState.inputType !== "image" || !data.generationAvailable;
    }

    result.innerHTML = `
      <strong>AI Plan Created Successfully</strong>
      <p>Brain: ${escapeAgentText(data.brain?.name || "TITAN BRAIN")}</p>
      <p>Version: ${escapeAgentText(data.brain?.version || "Unknown")}</p>
      <p>Status: ${escapeAgentText(data.status)}</p>
      <p>Input: ${escapeAgentText(data.inputType)}</p>
      <p>Object Category: ${escapeAgentText(data.objectAnalysis?.category || "Unknown")}</p>
      <p>Generation availability: ${data.generationAvailable ? "Ready" : "Not available yet"}</p>
      <p>${escapeAgentText(data.note || "Plan created.")}</p>
      ${
        agentState.inputType === "image"
          ? "<p>Next: Upload an image and press GENERATE 3D MODEL.</p>"
          : "<p>This input type is not ready for generation yet.</p>"
      }
    `;

    const blueprintReport = document.getElementById("agentBlueprintReport");
    if (blueprintReport) blueprintReport.innerHTML = renderAgentBlueprint(data);

    renderResearchReport(data.research);

  } catch (error) {
    console.error("Agent plan error:", error);
    result.textContent =
      "Could not connect to the AI Agent. Please try again.";
  } finally {
    agentState.busy = false;
    button.disabled = false;
    button.textContent = "CREATE AI PLAN";
  }
}

function isQuotaError(message) {
  const text = String(message || "").toLowerCase();

  return (
    text.includes("zerogpu") ||
    text.includes("quota") ||
    text.includes("runs limit") ||
    text.includes("exceeded your")
  );
}

async function request3DGeneration(imageData, outputStyle) {
  const response = await titanApi.request("/api/agent/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      image: imageData,
      outputStyle
    })
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(`Server returned an invalid response (${response.status}).`);
  }

  if (!response.ok || !data.success) {
    throw new Error(
      data.message ||
      data.error ||
      `Generation failed with HTTP ${response.status}.`
    );
  }

  const modelUrl = data.modelUrl || data.url || data.glbUrl;

  if (!modelUrl) {
    throw new Error("The server did not return a model URL.");
  }

  return {
    data,
    modelUrl
  };
}

async function generateAgentModel() {
  if (agentState.busy) return;

  const result = document.getElementById("agentResult");
  const button = document.getElementById("agentGenerateBtn");

  if (!agentState.plan) {
    result.textContent = "Please create an AI plan first.";
    return;
  }

  if (!agentState.plan.generationAvailable) {
    result.textContent = "3D generation is not available right now. Your design plan is still saved in this session.";
    return;
  }

  if (agentState.inputType !== "image") {
    result.textContent = "Only Image-to-3D generation is currently available.";
    return;
  }

  if (!agentState.imageFile) {
    result.textContent = "Please upload an image first.";
    return;
  }

  agentState.busy = true;
  button.disabled = true;
  button.textContent = "GENERATING 3D MODEL...";
  result.textContent = "Preparing your image...";

  try {
    const mode = document.getElementById("agentOptimizationMode")?.value || "balanced";
    const prepared = await prepareImageFor3D(agentState.imageFile, mode);
    const imageData = await imageToDataURL(prepared.file);
    const optimizationStatus = document.getElementById("agentOptimizationStatus");
    if (optimizationStatus) {
      optimizationStatus.textContent = prepared.optimized
        ? `Prepared locally: ${(prepared.originalBytes / 1024).toFixed(0)} KB → ${(prepared.preparedBytes / 1024).toFixed(0)} KB.`
        : "Original image used; optimization was unnecessary or unavailable.";
    }

    result.textContent = "Generating your 3D model...";

    const generationResult = await request3DGeneration(
      imageData,
      agentState.outputStyle
    );

    const filename = createAgentFilename(agentState.imageFile.name);

    window.dispatchEvent(
      new CustomEvent("ai3d:agent-model-ready", {
        detail: {
          modelUrl: generationResult.modelUrl,
          filename,
          textured: Boolean(generationResult.data.textured)
        }
      })
    );

    result.innerHTML = `
      <strong>3D Model Generated Successfully!</strong>
      <p>Format: GLB</p>
      ${generationResult.data.fallbackUsed ? "<p>Automatic recovery was used to complete generation.</p>" : ""}
      <p>Model is ready and has been sent to the 3D Viewer.</p>
    `;
  } catch (error) {
    console.error("Agent generation error:", error);

    result.textContent =
      `Generation failed: ${error.message || "Unknown error."}`;
  } finally {
    agentState.busy = false;
    button.disabled = false;
    button.textContent = "GENERATE 3D MODEL";
  }
}

function imageToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () =>
      reject(new Error("Could not read the selected image."));

    reader.readAsDataURL(file);
  });
}

function createAgentFilename(originalName) {
  const baseName = String(originalName || "ai-model")
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-z0-9-_]/gi, "-")
    .slice(0, 60);

  return `${baseName || "ai-model"}.glb`;
}

function escapeAgentText(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[character];
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", createAgentUI);
} else {
  createAgentUI();
}
