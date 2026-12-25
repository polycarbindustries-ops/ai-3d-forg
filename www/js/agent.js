
const API_BASE_URL = "https://ai-3d-forg.onrender.com";

const agentState = {
  inputType: "image",
  outputStyle: "standard",
  busy: false
};

function createAgentUI() {
  if (document.getElementById("agentPanel")) return;

  const panel = document.createElement("section");
  panel.id = "agentPanel";
  panel.className = "card studio-panel";

  panel.innerHTML = `
    <div class="panel-header">
      <h3>AI Agent Studio</h3>
      <span class="chip-info">Master Agent</span>
    </div>

    <p class="status-text">
      Describe what you want to create. The Master Agent will select a configured engine.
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

    <button
      type="button"
      id="agentPlanBtn"
      class="primary-action-btn"
    >
      CREATE AI PLAN
    </button>

    <div id="agentResult" class="status-text" aria-live="polite">
      Agent ready.
    </div>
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

  panel.querySelectorAll("[data-agent-type]").forEach((button) => {
    button.addEventListener("click", () => {
      agentState.inputType = button.dataset.agentType;

      panel.querySelectorAll("[data-agent-type]").forEach((item) => {
        item.classList.toggle("active", item === button);
      });
    });
  });

  panel.querySelectorAll("[data-agent-style]").forEach((button) => {
    button.addEventListener("click", () => {
      agentState.outputStyle = button.dataset.agentStyle;

      panel.querySelectorAll("[data-agent-style]").forEach((item) => {
        item.classList.toggle("active", item === button);
      });
    });
  });

  document
    .getElementById("agentPlanBtn")
    ?.addEventListener("click", createAgentPlan);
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
  result.textContent = "Connecting to Master Agent...";

  try {
    const response = await fetch(`${API_BASE_URL}/api/agent/plan`, {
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

    const engine = data.selectedEngine;

    result.innerHTML = `
      <strong>AI Plan Created Successfully</strong>
      <p>Status: ${escapeAgentText(data.status)}</p>
      <p>Input: ${escapeAgentText(data.inputType)}</p>
      <p>Selected Engine: ${escapeAgentText(engine?.name || "Unknown")}</p>
      <p>Output: ${escapeAgentText((engine?.output || []).join(", "))}</p>
      <p>${escapeAgentText(data.note || "Plan created. Generation has not started.")}</p>
    `;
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
