import { initViewer } from "./viewer/scene.js";

const viewerContainer = document.getElementById("viewer");
const statusEl = document.getElementById("status");
const glbUpload = document.getElementById("glbUpload");
const downloadBtn = document.getElementById("downloadBtn");

// Text-to-3D UI elements
const btnTextTo3D = document.getElementById("btnTextTo3D");
const btnImageTo3D = document.getElementById("btnImageTo3D");
const btnVideoTo3D = document.getElementById("btnVideoTo3D");
const textTo3DPanel = document.getElementById("textTo3DPanel");

const promptInput = document.getElementById("promptInput");
const charCount = document.getElementById("charCount");
const styleSelector = document.getElementById("styleSelector");
const qualitySelector = document.getElementById("qualitySelector");
const generateBtn = document.getElementById("generateBtn");
const genProgressWrap = document.getElementById("genProgressWrap");
const genProgressFill = document.getElementById("genProgressFill");
const genProgressText = document.getElementById("genProgressText");

// State
let selectedStyle = "Realistic";
let selectedQuality = "Standard";
let currentModelUrl = null;
let currentModelName = "ai-3d-forge-model.glb";
let isObjectUrl = false;

const viewer = initViewer(viewerContainer);

function setStatus(message, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? "#f87171" : "#008cff";
}

function updateDownloadState(url, filename) {
  if (isObjectUrl && currentModelUrl && currentModelUrl !== url) {
    URL.revokeObjectURL(currentModelUrl);
    isObjectUrl = false;
  }
  currentModelUrl = url;
  currentModelName = filename || "ai-3d-forge-model.glb";
  downloadBtn.disabled = !currentModelUrl;
}

// Mode switching
function setActiveMode(activeBtn) {
  [btnTextTo3D, btnImageTo3D, btnVideoTo3D].forEach((btn) => {
    btn.classList.toggle("active", btn === activeBtn);
  });
}

btnTextTo3D.addEventListener("click", () => {
  setActiveMode(btnTextTo3D);
  textTo3DPanel.classList.remove("hidden");
  setStatus("TEXT-TO-3D STUDIO READY");
});

btnImageTo3D.addEventListener("click", () => {
  setActiveMode(btnImageTo3D);
  textTo3DPanel.classList.add("hidden");
  setStatus("IMAGE-TO-3D COMING IN NEXT PHASE");
});

btnVideoTo3D.addEventListener("click", () => {
  setActiveMode(btnVideoTo3D);
  textTo3DPanel.classList.add("hidden");
  setStatus("VIDEO-TO-3D COMING IN NEXT PHASE");
});

// Prompt character count
promptInput.addEventListener("input", () => {
  charCount.textContent = `${promptInput.value.length} / 300`;
});

// Quick example prompts
document.querySelectorAll(".pill-btn").forEach((pill) => {
  pill.addEventListener("click", () => {
    promptInput.value = pill.dataset.prompt || "";
    charCount.textContent = `${promptInput.value.length} / 300`;
    promptInput.focus();
  });
});

// Style selection
styleSelector.addEventListener("click", (e) => {
  const btn = e.target.closest(".option-btn");
  if (!btn) return;
  selectedStyle = btn.dataset.style;
  styleSelector.querySelectorAll(".option-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
});

// Quality selection
qualitySelector.addEventListener("click", (e) => {
  const btn = e.target.closest(".option-btn");
  if (!btn) return;
  selectedQuality = btn.dataset.quality;
  qualitySelector.querySelectorAll(".option-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
});

// Generate 3D Button (UI + Prompt Pipeline Ready for API)
generateBtn.addEventListener("click", async () => {
  const prompt = promptInput.value.trim();
  if (!prompt) {
    setStatus("Please enter a prompt first!", true);
    promptInput.focus();
    return;
  }

  generateBtn.disabled = true;
  genProgressWrap.classList.remove("hidden");
  genProgressFill.style.width = "10%";
  genProgressText.textContent = `Queued (${selectedStyle}, ${selectedQuality})...`;
  setStatus("PREPARING AI 3D PROMPT...");

  const steps = [
    { pct: 35, text: "Analyzing prompt structure..." },
    { pct: 65, text: `Applying ${selectedStyle} geometry rules...` },
    { pct: 90, text: "Checking AI 3D API connection..." },
    { pct: 100, text: "UI Ready — Connect AI 3D API in Phase 3 to generate mesh." }
  ];

  for (const step of steps) {
    await new Promise((r) => setTimeout(r, 450));
    genProgressFill.style.width = `${step.pct}%`;
    genProgressText.textContent = step.text;
  }

  console.log("AI 3D FORGE Prompt Payload:", {
    prompt,
    style: selectedStyle,
    quality: selectedQuality
  });

  setStatus(`PROMPT READY (${selectedStyle} | ${selectedQuality}) — API NOT CONNECTED YET`);
  generateBtn.disabled = false;
});

// Existing GLB Upload Feature
glbUpload.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  const objectUrl = URL.createObjectURL(file);
  setStatus(`LOADING: ${file.name}...`);

  try {
    await viewer.loadModel(objectUrl, {
      onProgress: (xhr) => {
        if (xhr && xhr.lengthComputable) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          setStatus(`LOADING: ${file.name} (${percent}%)`);
        }
      }
    });

    updateDownloadState(objectUrl, file.name);
    isObjectUrl = true;
    setStatus(`MODEL LOADED: ${file.name}`);
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    setStatus(`FAILED TO LOAD: ${file.name}`, true);
    console.error(err);
  }
});

// Download GLB Feature
downloadBtn.addEventListener("click", () => {
  if (!currentModelUrl) return;
  const a = document.createElement("a");
  a.href = currentModelUrl;
  a.download = currentModelName;
  document.body.appendChild(a);
  a.click();
  a.remove();
});
