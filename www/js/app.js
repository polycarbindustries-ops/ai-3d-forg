
import { initViewer } from "./viewer/scene.js";

const viewerElement = document.getElementById("viewer");
const statusElement = document.getElementById("status");
const uploadInput = document.getElementById("glbUpload");

let viewer = null;
const modelUrls = [];

try {
  viewer = initViewer(viewerElement);

  statusElement.textContent =
    "3D ENGINE READY";

} catch (error) {
  console.error(error);
  statusElement.textContent =
    "3D ENGINE ERROR: " + error.message;
}

window.createModel = function (type) {
  statusElement.textContent =
    type.toUpperCase() + " TO 3D: COMING SOON";
};

if (uploadInput) {
  uploadInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];

    if (!file || !viewer) return;

    if (!file.name.toLowerCase().endsWith(".glb")) {
      statusElement.textContent =
        "Please select a GLB file.";
      return;
    }

    const url = URL.createObjectURL(file);
    modelUrls.push(url);

    statusElement.textContent =
      "Loading: " + file.name;

    viewer.loadModel(url);

    statusElement.textContent =
      "GLB loading started: " + file.name;
  });
}

window.addEventListener("pagehide", () => {
  modelUrls.forEach(url => URL.revokeObjectURL(url));
});
