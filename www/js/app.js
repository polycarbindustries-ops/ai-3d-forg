
import { initViewer } from "./viewer/scene.js";

const viewerElement =
  document.getElementById("viewer");

const statusElement =
  document.getElementById("status");

let viewer = null;

try {
  viewer = initViewer(viewerElement);

  statusElement.textContent =
    "3D ENGINE INITIALIZED SUCCESSFULLY";

} catch (error) {
  console.error(error);

  statusElement.textContent =
    "3D Viewer initialization failed";
}

window.createModel = function (type) {

  const messages = {
    text: "Text to 3D selected",
    image: "Image to 3D selected",
    video: "Video to 3D selected"
  };

  statusElement.textContent =
    messages[type] || "System Ready";
};
