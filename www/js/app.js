
import { initViewer } from "./viewer/scene.js";

// Live Render Backend
const API_BASE_URL = "https://ai-3d-forg.onrender.com";

// Common UI
const viewerContainer = document.getElementById("viewer");
const statusEl = document.getElementById("status");
const glbUpload = document.getElementById("glbUpload");
const downloadBtn = document.getElementById("downloadBtn");

// Mode buttons and panels
const btnTextTo3D = document.getElementById("btnTextTo3D");
const btnImageTo3D = document.getElementById("btnImageTo3D");
const btnVideoTo3D = document.getElementById("btnVideoTo3D");

const textTo3DPanel = document.getElementById("textTo3DPanel");
const imageTo3DPanel = document.getElementById("imageTo3DPanel");

// Text-to-3D elements
const promptInput = document.getElementById("promptInput");
const charCount = document.getElementById("charCount");
const styleSelector = document.getElementById("styleSelector");
const qualitySelector = document.getElementById("qualitySelector");
const generateBtn = document.getElementById("generateBtn");
const genProgressWrap = document.getElementById("genProgressWrap");
const genProgressFill = document.getElementById("genProgressFill");
const genProgressText = document.getElementById("genProgressText");

// Image-to-3D elements
const imageUpload = document.getElementById("imageUpload");
const imagePreviewWrap = document.getElementById("imagePreviewWrap");
const imagePreview = document.getElementById("imagePreview");
const imageFileName = document.getElementById("imageFileName");
const imageGenerateBtn = document.getElementById("imageGenerateBtn");
const imageProgressWrap = document.getElementById("imageProgressWrap");
const imageProgressFill = document.getElementById("imageProgressFill");
const imageProgressText = document.getElementById("imageProgressText");

// State
let selectedStyle = "Realistic";
let selectedQuality = "Standard";

let currentModelUrl = null;
let currentModelName = "ai-3d-forge-model.glb";
let isObjectUrl = false;

let selectedImageFile = null;
let imagePreviewUrl = null;

const viewer = initViewer(viewerContainer);

// Status helper
function setStatus(message, isError = false) {
  if (!statusEl) return;

  statusEl.textContent = message;
  statusEl.style.color = isError ? "#f87171" : "#008cff";
}

// Download helper
function updateDownloadState(url, filename, objectUrl = false) {
  if (
    isObjectUrl &&
    currentModelUrl &&
    currentModelUrl !== url
  ) {
    URL.revokeObjectURL(currentModelUrl);
  }

  currentModelUrl = url;
  currentModelName = filename || "ai-3d-forge-model.glb";
  isObjectUrl = objectUrl;

  if (downloadBtn) {
    downloadBtn.disabled = !currentModelUrl;
  }
}

// Safe filename
function createSafeFilename(name) {
  return (
    name
      .toLowerCase()
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "ai-3d-forge-model"
  ) + ".glb";
}

// Mode switching
function setActiveMode(activeBtn) {
  [btnTextTo3D, btnImageTo3D, btnVideoTo3D].forEach((btn) => {
    if (btn) {
      btn.classList.toggle("active", btn === activeBtn);
    }
  });
}

btnTextTo3D?.addEventListener("click", () => {
  setActiveMode(btnTextTo3D);

  textTo3DPanel?.classList.remove("hidden");
  imageTo3DPanel?.classList.add("hidden");

  setStatus("TEXT-TO-3D STUDIO READY");
});

btnImageTo3D?.addEventListener("click", () => {
  setActiveMode(btnImageTo3D);

  textTo3DPanel?.classList.add("hidden");
  imageTo3DPanel?.classList.remove("hidden");

  setStatus("IMAGE-TO-3D STUDIO READY");
});

btnVideoTo3D?.addEventListener("click", () => {
  setActiveMode(btnVideoTo3D);

  textTo3DPanel?.classList.add("hidden");
  imageTo3DPanel?.classList.add("hidden");

  setStatus("VIDEO-TO-3D COMING SOON");
});

// Text prompt character count
promptInput?.addEventListener("input", () => {
  if (charCount) {
    charCount.textContent = `${promptInput.value.length} / 300`;
  }
});

// Quick prompts
document.querySelectorAll(".pill-btn").forEach((pill) => {
  pill.addEventListener("click", () => {
    if (!promptInput) return;

    promptInput.value = pill.dataset.prompt || "";

    if (charCount) {
      charCount.textContent = `${promptInput.value.length} / 300`;
    }

    promptInput.focus();
  });
});

// Style selection
styleSelector?.addEventListener("click", (event) => {
  const btn = event.target.closest(".option-btn");

  if (!btn) return;

  selectedStyle = btn.dataset.style;

  styleSelector.querySelectorAll(".option-btn").forEach((item) => {
    item.classList.toggle("active", item === btn);
  });
});

// Quality selection
qualitySelector?.addEventListener("click", (event) => {
  const btn = event.target.closest(".option-btn");

  if (!btn) return;

  selectedQuality = btn.dataset.quality;

  qualitySelector.querySelectorAll(".option-btn").forEach((item) => {
    item.classList.toggle("active", item === btn);
  });
});

// Backend health check
async function checkBackendHealth() {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    const data = await response.json();

    if (response.ok && data.success) {
      setStatus("BACKEND CONNECTED");
      console.log("AI 3D FORGE backend connected:", data);
    }
  } catch (error) {
    console.warn("Backend may be sleeping or unavailable:", error);
  }
}

checkBackendHealth();

// TEXT-TO-3D
generateBtn?.addEventListener("click", async () => {
  const prompt = promptInput?.value.trim();

  if (!prompt) {
    setStatus("Please enter a prompt first!", true);
    promptInput?.focus();
    return;
  }

  generateBtn.disabled = true;

  genProgressWrap?.classList.remove("hidden");

  if (genProgressFill) genProgressFill.style.width = "15%";
  if (genProgressText) {
    genProgressText.textContent = "Connecting to backend...";
  }

  setStatus("SENDING TEXT PROMPT...");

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
      throw new Error(
        data.error ||
        data.message ||
        `Server error (${response.status})`
      );
    }

    const modelUrl = data.modelUrl || data.url || data.glbUrl;

    if (modelUrl) {
      if (genProgressFill) genProgressFill.style.width = "75%";

      if (genProgressText) {
        genProgressText.textContent = "Loading 3D model...";
      }

      await viewer.loadModel(modelUrl);

      updateDownloadState(
        modelUrl,
        createSafeFilename(prompt),
        false
      );

      if (genProgressFill) genProgressFill.style.width = "100%";

      if (genProgressText) {
        genProgressText.textContent = "3D model loaded!";
      }

      setStatus("TEXT-TO-3D MODEL LOADED");
    } else if (data.taskId) {
      if (genProgressFill) genProgressFill.style.width = "100%";

      if (genProgressText) {
        genProgressText.textContent = `Job started: ${data.taskId}`;
      }

      setStatus("GENERATION TASK STARTED");
    } else {
      throw new Error(data.message || "No model URL received.");
    }

  } catch (error) {
    console.error("Text-to-3D error:", error);

    if (genProgressText) {
      genProgressText.textContent = error.message;
    }

    setStatus(`TEXT-TO-3D ERROR: ${error.message}`, true);

  } finally {
    generateBtn.disabled = false;
  }
});

// IMAGE PREVIEW
imageUpload?.addEventListener("change", () => {
  const file = imageUpload.files?.[0];

  selectedImageFile = null;

  if (imagePreviewUrl) {
    URL.revokeObjectURL(imagePreviewUrl);
    imagePreviewUrl = null;
  }

  if (imagePreviewWrap) {
    imagePreviewWrap.classList.add("hidden");
  }

  if (imageGenerateBtn) {
    imageGenerateBtn.disabled = true;
  }

  if (!file) return;

  const allowedTypes = [
    "image/png",
    "image/jpeg",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    setStatus("Please select PNG, JPG or WEBP image.", true);
    imageUpload.value = "";
    return;
  }

  // Backend image buffer limit is approximately 7 MB.
  if (file.size > 7 * 1024 * 1024) {
    setStatus("Image is too large. Maximum size is 7 MB.", true);
    imageUpload.value = "";
    return;
  }

  selectedImageFile = file;

  imagePreviewUrl = URL.createObjectURL(file);

  if (imagePreview) {
    imagePreview.src = imagePreviewUrl;
  }

  if (imageFileName) {
    imageFileName.textContent = file.name;
  }

  imagePreviewWrap?.classList.remove("hidden");

  if (imageGenerateBtn) {
    imageGenerateBtn.disabled = false;
  }

  setStatus("IMAGE SELECTED — READY TO GENERATE");
});

// Convert image to Base64 Data URL
function imageToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read image."));
        return;
      }

      resolve(reader.result);
    };

    reader.onerror = () => {
      reject(new Error("Failed to read selected image."));
    };

    reader.readAsDataURL(file);
  });
}

// IMAGE-TO-3D GENERATION
imageGenerateBtn?.addEventListener("click", async () => {
  if (!selectedImageFile) {
    setStatus("Please select an image first.", true);
    return;
  }

  imageGenerateBtn.disabled = true;

  imageProgressWrap?.classList.remove("hidden");

  if (imageProgressFill) {
    imageProgressFill.style.width = "10%";
  }

  if (imageProgressText) {
    imageProgressText.textContent = "Preparing your image...";
  }

  setStatus("CONNECTING TO HUGGING FACE AI...");

  try {
    // Convert selected image into a data URL.
    const imageData = await imageToDataURL(selectedImageFile);

    if (imageProgressFill) {
      imageProgressFill.style.width = "25%";
    }

    if (imageProgressText) {
      imageProgressText.textContent = "Sending image to AI server...";
    }

    // Send image to Render backend.
    const response = await fetch(
      `${API_BASE_URL}/api/image-to-3d`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          image: imageData
        })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error ||
        data.message ||
        `Server error (${response.status})`
      );
    }

    const modelUrl = data.modelUrl || data.url || data.glbUrl;

    if (!modelUrl) {
      throw new Error("AI server did not return a 3D model URL.");
    }

    if (imageProgressFill) {
      imageProgressFill.style.width = "80%";
    }

    if (imageProgressText) {
      imageProgressText.textContent = "Loading generated 3D model...";
    }

    // Load generated model into existing Three.js viewer.
    await viewer.loadModel(modelUrl);

    updateDownloadState(
      modelUrl,
      createSafeFilename(selectedImageFile.name),
      false
    );

    if (imageProgressFill) {
      imageProgressFill.style.width = "100%";
    }

    if (imageProgressText) {
      imageProgressText.textContent = "Image-to-3D generation complete!";
    }

    setStatus("IMAGE-TO-3D MODEL GENERATED SUCCESSFULLY");

  } catch (error) {
    console.error("Image-to-3D error:", error);

    if (imageProgressText) {
      imageProgressText.textContent = error.message;
    }

    setStatus(`IMAGE-TO-3D ERROR: ${error.message}`, true);

  } finally {
    imageGenerateBtn.disabled = !selectedImageFile;
  }
});

// EXISTING GLB / GLTF UPLOAD
glbUpload?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  const objectUrl = URL.createObjectURL(file);

  setStatus(`LOADING MODEL: ${file.name}`);

  try {
    await viewer.loadModel(objectUrl, {
      onProgress: (xhr) => {
        if (xhr && xhr.lengthComputable) {
          const percent = Math.round(
            (xhr.loaded / xhr.total) * 100
          );

          setStatus(`LOADING MODEL: ${percent}%`);
        }
      }
    });

    updateDownloadState(objectUrl, file.name, true);

    setStatus(`MODEL LOADED: ${file.name}`);

  } catch (error) {
    URL.revokeObjectURL(objectUrl);

    setStatus(`FAILED TO LOAD: ${file.name}`, true);

    console.error("GLB upload error:", error);
  }
});

// DOWNLOAD GLB
downloadBtn?.addEventListener("click", () => {
  if (!currentModelUrl) return;

  const link = document.createElement("a");

  link.href = currentModelUrl;
  link.download = currentModelName;

  document.body.appendChild(link);
  link.click();
  link.remove();
});

// Cleanup temporary image preview URL.
window.addEventListener("beforeunload", () => {
  if (imagePreviewUrl) {
    URL.revokeObjectURL(imagePreviewUrl);
  }

  if (isObjectUrl && currentModelUrl) {
    URL.revokeObjectURL(currentModelUrl);
  }
});
