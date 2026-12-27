import { apiFetch } from "./apiClient.js";


const API_BASE_URL = "https://ai-3d-forg.onrender.com";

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

    <div id="agentResearchReport" class="status-text" aria-live="polite"></div>
    <section id="agentAdvisories" class="titan-advisory-panel" aria-live="polite">
      <div class="titan-advisory-heading"><h3>Advisory / Suggestions</h3><span>Review only · never auto-applied</span></div>
      <div id="agentAdvisoryList"><p class="status-text">Advisories appear after the plan check.</p></div>
    </section>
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

function renderAgentAdvisories(items) {
  const root = document.getElementById("agentAdvisoryList");
  if (!root) return;
  root.replaceChildren();
  const list = Array.isArray(items) ? items.slice(0, 20) : [];
  if (!list.length) {
    const empty = document.createElement("p");
    empty.textContent = "No advisory records returned.";
    root.append(empty);
    return;
  }
  for (const item of list) {
    const card = document.createElement("article");
    card.className = "titan-advisory-item";
    const title = document.createElement("strong");
    title.textContent = String(item.title || "Advisory / Suggestion");
    const meta = document.createElement("small");
    meta.textContent = [item.source || "system", item.severity || "info", item.code || "ADVISORY"].join(" · ");
    const message = document.createElement("p");
    message.textContent = String(item.message || "");
    const suggestion = document.createElement("p");
    suggestion.textContent = "Suggestion: " + String(item.suggestion || "Review manually.");
    const decision = document.createElement("small");
    decision.textContent = "Decision: advisory-only · Applied: no";
    card.append(title, meta, message, suggestion, decision);
    root.append(card);
  }
}

function renderResearchReport(research) {
  const container = document.getElementById("agentResearchReport");

  if (!container) return;

  if (!research || typeof research !== "object") {
    container.textContent = "Research data was not returned by the server.";
    return;
  }

  const status = escapeAgentText(research.status || "unknown");
  const query = escapeAgentText(research.query || "Not available");
  const provider = escapeAgentText(research.provider || "Not specified");

  const sources = Array.isArray(research.sources)
    ? research.sources.slice(0, 5)
    : [];

  const summary = escapeAgentText(
    research.summary || "No research summary available."
  );

  const sourceHTML = sources.length
    ? sources.map((source) => {
        const title = escapeAgentText(source.title || "Untitled source");
        const snippet = escapeAgentText(source.snippet || "");

        let safeLink = "";

        try {
          const parsedURL = new URL(source.url);

          if (
            parsedURL.protocol === "https:" &&
            parsedURL.hostname === "en.wikipedia.org"
          ) {
            safeLink = parsedURL.href;
          }
        } catch {
          safeLink = "";
        }

        return `
          <div class="agent-research-source">
            <p><strong>${title}</strong></p>
            ${snippet ? `<p>${snippet}</p>` : ""}
            ${
              safeLink
                ? `<p><a href="${escapeAgentText(safeLink)}" target="_blank" rel="noopener noreferrer">Open Wikipedia Source</a></p>`
                : ""
            }
          </div>
        `;
      }).join("")
    : "<p>No sources returned.</p>";

  const errorHTML = research.error
    ? `<p><strong>Research Error:</strong> ${escapeAgentText(research.error)}</p>`
    : "";

  container.innerHTML = `
    <section class="agent-research-panel">
      <h3>TITAN BRAIN RESEARCH REPORT</h3>

      <p><strong>Research Status:</strong> ${status}</p>
      <p><strong>Provider:</strong> ${provider}</p>
      <p><strong>Search Query:</strong> ${query}</p>

      <div class="agent-research-summary">
        <h4>Research Summary</h4>
        <p>${summary}</p>
      </div>

      <div class="agent-research-sources">
        <h4>Research Sources (${sources.length})</h4>
        ${sourceHTML}
      </div>

      ${errorHTML}
    </section>
  `;

  const summaryPanel = container.querySelector(".agent-research-summary");
  if (summaryPanel) {
    requestAnimationFrame(() => {
      summaryPanel.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "nearest"
      });
    });
  }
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
    const response = await apiFetch(`${API_BASE_URL}/api/agent/plan`, {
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
      renderAgentAdvisories(data.advisories || (data.advisory ? [data.advisory] : []));
      return;
    }

    agentState.plan = data;
    renderAgentAdvisories(data.advisories || []);

    const engine = data.selectedEngine;
    const generateButton = document.getElementById("agentGenerateBtn");

    if (agentState.inputType === "image") {
      generateButton.disabled = false;
    }

    result.innerHTML = `
      <strong>AI Plan Created Successfully</strong>
      <p>Brain: ${escapeAgentText(data.brain?.name || "TITAN BRAIN")}</p>
      <p>Version: ${escapeAgentText(data.brain?.version || "Unknown")}</p>
      <p>Status: ${escapeAgentText(data.status)}</p>
      <p>Input: ${escapeAgentText(data.inputType)}</p>
      <p>Object Category: ${escapeAgentText(data.objectAnalysis?.category || "Unknown")}</p>
      <p>Selected Engine: ${escapeAgentText(engine?.name || "Unknown")}</p>
      <p>Endpoint: ${escapeAgentText(engine?.endpoint || "Not configured")}</p>
      <p>Output: ${escapeAgentText((engine?.output || []).join(", "))}</p>
      <p>${escapeAgentText(data.note || "Plan created.")}</p>
      ${
        agentState.inputType === "image"
          ? "<p>Next: Upload an image and press GENERATE 3D MODEL.</p>"
          : "<p>This input type is not ready for generation yet.</p>"
      }
    `;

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

async function request3DGeneration(endpoint, imageData) {
  const response = await apiFetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    timeoutMs: 300_000,
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      image: imageData
    })
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(`Server returned an invalid response (${response.status}).`);
  }

  if (!response.ok || !data.success) {
    const error = new Error(
      data.message ||
      data.error ||
      `Generation failed with HTTP ${response.status}.`
    );
    error.code = data.code || "GENERATION_REQUEST_FAILED";
    error.advisory = data.advisory || null;
    error.advisories = Array.isArray(data.advisories) ? data.advisories : [];
    throw error;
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

  if (!agentState.plan?.selectedEngine?.endpoint) {
    result.textContent = "Please create an AI plan first.";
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
    const imageData = await imageToDataURL(agentState.imageFile);

    const selectedEngine = agentState.plan.selectedEngine;
    let activeEngine = selectedEngine;
    let generationResult;

    result.textContent =
      `Starting generation with ${selectedEngine.name}...`;

    try {
      generationResult = await request3DGeneration(
        selectedEngine.endpoint,
        imageData
      );
    } catch (firstError) {
      console.error("Primary engine failed:", firstError);

      const alternatives = Array.isArray(agentState.plan.alternatives)
        ? agentState.plan.alternatives
        : [];

      const backupEngine = alternatives.find((engine) =>
        engine.endpoint &&
        engine.endpoint !== selectedEngine.endpoint &&
        engine.id === "hunyuan3d-2-shape"
      );

      if (firstError.code === "HF_FREE_QUOTA_LOCKED" || !isQuotaError(firstError.message) || !backupEngine) {
        throw firstError;
      }

      result.textContent =
        "Textured engine quota exhausted. Switching to Standard Hunyuan3D-2...";

      activeEngine = backupEngine;

      generationResult = await request3DGeneration(
        backupEngine.endpoint,
        imageData
      );
    }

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
      <p>Engine: ${escapeAgentText(activeEngine.name)}</p>
      <p>Format: GLB</p>
      ${
        activeEngine.id !== selectedEngine.id
          ? "<p>Automatic fallback: Standard engine used successfully.</p>"
          : ""
      }
      <p>Model is ready and has been sent to the 3D Viewer.</p>
    `;
  } catch (error) {
    console.error("Agent generation error:", error);
    renderAgentAdvisories(error.advisories || (error.advisory ? [error.advisory] : []));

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
