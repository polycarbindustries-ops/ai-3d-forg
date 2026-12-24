import { initViewer } from "./viewer/scene.js";

// Live Render Backend URL
const API_BASE_URL = "https://ai-3d-forg.onrender.com";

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

// Check backend health silently on load
async function checkBackendHealth() {
  try {
    const res = await fetch(`${API_BASE_URL}/health`);
    if (res.ok) {
      setStatus("API CONNECTED — TEXT-TO-3D READY");
    }
  } catch (err) {
    console.warn("Backend waking up or unreachable:", err);
  }
}
checkBackendHealth();

// Generate 3D Button (Connected to Live Render Backend)
generateBtn.addEventListener("click", async () => {
  const prompt = promptInput.value.trim();
  if (!prompt) {
    setStatus("Please enter a prompt first!", true);
    promptInput.focus();
    return;
  }

  generateBtn.disabled = true;
  genProgressWrap.classList.remove("hidden");
  genProgressFill.style.width = "15%";
  genProgressText.textContent = "Connecting to AI 3D backend...";
  setStatus("SENDING PROMPT TO SERVER...");

  try {
    const response = await fetch(`${API_BASE_URL}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt,
        style: selectedStyle,
        quality: selectedQuality
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || data.message || `Server error (${response.status})`);
    }

    genProgressFill.style.width = "60%";
    genProgressText.textContent = "Processing 3D model response...";

    // If backend returns a direct GLB URL
    const modelUrl = data.modelUrl || data.url || data.glbUrl;
    if (modelUrl) {
      genProgressFill.style.width = "85%";
      genProgressText.textContent = "Loading generated 3D model...";

      await viewer.loadModel(modelUrl, {
        onProgress: (xhr) => {
          if (xhr && xhr.lengthComputable) {
            const percent = Math.round((xhr.loaded / xhr.total) * 100);
            setStatus(`LOADING GENERATED MODEL (${percent}%)`);
          }
        }
      });

      const safeName =
        prompt
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 30) || "ai-3d-forge-model";

      updateDownloadState(modelUrl, `${safeName}.glb`);
      isObjectUrl = false;
      genProgressFill.style.width = "100%";
      genProgressText.textContent = "3D Model Generated!";
      setStatus(`GENERATED: ${selectedStyle} | ${selectedQuality}`);
    } else if (data.taskId) {
      // Async job returned (e.g., Tripo3D task ID)
      genProgressFill.style.width = "100%";
      genProgressText.textContent = `Job started (ID: ${data.taskId})`;
      setStatus(`TASK QUEUED: ${data.taskId}`);
    } else {
      genProgressFill.style.width = "100%";
      genProgressText.textContent = data.message || "Connected to backend successfully!";
      setStatus("SERVER RESPONDED OK");
    }
  } catch (err) {
    console.error("Generation error:", err);
    genProgressFill.style.width = "100%";
    genProgressText.textContent = err.message || "Failed to connect to backend.";
    setStatus(`ERROR: ${err.message || "API CONNECTION FAILED"}`, true);
  } finally {
    generateBtn.disabled = false;
  }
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
