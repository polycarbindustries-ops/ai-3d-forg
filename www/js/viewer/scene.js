
import * as THREE from "three";
import { OrbitControls } from
  "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from
  "three/addons/loaders/GLTFLoader.js";

let scene;
let camera;
let renderer;
let controls;
let currentModel = null;

export function initViewer(container) {

  if (!container) {
    throw new Error("Viewer container not found");
  }

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#111d30");

  camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    1000
  );

  camera.position.set(4, 3, 6);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );

  renderer.outputColorSpace = THREE.SRGBColorSpace;

  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  controls = new OrbitControls(
    camera,
    renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.enableZoom = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.5;

  const ambient = new THREE.HemisphereLight(
    0xffffff,
    0x304050,
    2
  );

  scene.add(ambient);

  const light = new THREE.DirectionalLight(
    0xffffff,
    3
  );

  light.position.set(5, 8, 5);
  scene.add(light);

  const grid = new THREE.GridHelper(
    10, 20, 0x287fc0, 0x263b55
  );

  scene.add(grid);

  const animate = () => {
    requestAnimationFrame(animate);

    controls.update();
    renderer.render(scene, camera);
  };

  animate();

  const resizeObserver = new ResizeObserver(() => {
    const width = container.clientWidth;
    const height = container.clientHeight;

    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
  });

  resizeObserver.observe(container);

  return {
    loadModel,
    dispose
  };
}

function loadModel(url) {

  const loader = new GLTFLoader();

  loader.load(
    url,

    (gltf) => {

      if (currentModel) {
        scene.remove(currentModel);
      }

      currentModel = gltf.scene;

      const box = new THREE.Box3().setFromObject(
        currentModel
      );

      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      currentModel.position.sub(center);

      const maxSize = Math.max(
        size.x, size.y, size.z
      );

      const scale = 3 / (maxSize || 1);

      currentModel.scale.setScalar(scale);

      scene.add(currentModel);

      camera.position.set(4, 3, 6);
      controls.target.set(0, 0, 0);
      controls.update();
    },

    undefined,

    (error) => {
      console.error("GLB loading failed:", error);
    }
  );
}

function dispose() {

  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
  }
}
