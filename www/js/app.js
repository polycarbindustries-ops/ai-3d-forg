
import { initViewer } from "./viewer/scene.js";

const viewerElement = document.getElementById("viewer");
const statusElement = document.getElementById("status");
const uploadInput = document.getElementById("glbUpload");

let viewer = null;
const modelUrls = new Set();

function setStatus(message) {
  if (statusElement) {
    statusElement.textContent = message;
  }
}

// Initialize 3D Viewer
try {
  if (!viewerElement) {
    throw new Error("3D viewer element not found.");
  }

  viewer = initViewer(viewerElement);
  setStatus("3D ENGINE READY");

} catch (error) {
  console.error("3D Engine Error:", error);
  setStatus("3D ENGINE ERROR: " + error.message);
}

// AI generation modes
window.createModel = function (type) {
  const supportedTypes = ["text", "image", "video"];

  if (!supportedTypes.includes(type)) {
    setStatus("Invalid generation mode.");
    return;
  }

  setStatus(type.toUpperCase() + " TO 3D: COMING SOON");
};

// GLB Upload
if (uploadInput) {
  uploadInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!viewer) {
      setStatus("3D VIEWER IS NOT AVAILABLE.");
      return;
    }

    if (!file.name.toLowerCase().endsWith(".glb")) {
      setStatus("PLEASE SELECT A GLB FILE.");
      uploadInput.value = "";
      return;
    }

    const url = URL.createObjectURL(file);
    modelUrls.add(url);

    setStatus("LOADING: " + file.name);

    try {
      await viewer.loadModel(url);

      setStatus("MODEL LOADED: " + file.name);

    } catch (error) {
      console.error("GLB Upload Error:", error);

      setStatus(
        "MODEL LOAD FAILED: " +
        (error.message || "Unknown error")
      );

      URL.revokeObjectURL(url);
      modelUrls.delete(url);

    } finally {
      uploadInput.value = "";
    }
  });

} else {
  setStatus("GLB UPLOAD INPUT NOT FOUND.");
}

// Cleanup
window.addEventListener("pagehide", () => {
  if (viewer) {
    viewer.dispose();
    viewer = null;
  }

  for (const url of modelUrls) {
    URL.revokeObjectURL(url);
  }

  modelUrls.clear();
}, { once: true });
