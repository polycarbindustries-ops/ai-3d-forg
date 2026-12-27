
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {getViewerQualityProfile} from "./qualityProfile.js";

const gltfLoader = new GLTFLoader();

function createDisposalRegistry() {
  return { geometries: new Set(), materials: new Set(), textures: new Set() };
}

function disposeMaterial(material, registry = createDisposalRegistry()) {
  if (!material) return;
  const materials = Array.isArray(material) ? material : [material];
  for (const item of materials) {
    if (!item || registry.materials.has(item)) continue;
    registry.materials.add(item);
    for (const key of Object.keys(item)) {
      const value = item[key];
      if (value && value.isTexture && !registry.textures.has(value)) {
        registry.textures.add(value);
        value.dispose();
      }
    }
    item.dispose();
  }
}

function disposeObject3D(object, registry = createDisposalRegistry()) {
  if (!object) return registry;
  object.traverse((child) => {
    if (child.geometry && !registry.geometries.has(child.geometry)) {
      registry.geometries.add(child.geometry);
      child.geometry.dispose();
    }
    if (child.material) disposeMaterial(child.material, registry);
  });
  return registry;
}

function disposeGltfResources(gltf) {
  if (!gltf || !gltf.scene) return;
  disposeObject3D(gltf.scene);
}

function safeCallback(callback, ...args) {
  if (typeof callback !== "function") return;

  try {
    callback(...args);
  } catch (error) {
    console.error("Viewer callback error:", error);
  }
}

export function initViewer(container) {
  if (!container) {
    throw new Error("Viewer container not found");
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101722);

  const camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight || 1,
    0.1,
    1000
  );

  camera.position.set(4, 3, 5);

  const qualityProfile=getViewerQualityProfile({deviceMemory:navigator.deviceMemory,viewportWidth:window.innerWidth});
  const lowMemoryDevice=qualityProfile.lowMemoryDevice;
  const renderer = new THREE.WebGLRenderer({
    antialias: qualityProfile.antialias,
    alpha: false,
    powerPreference: qualityProfile.powerPreference
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, qualityProfile.pixelRatioCap)
  );

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  renderer.shadowMap.enabled = !lowMemoryDevice;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  container.appendChild(renderer.domElement);

  // PROFESSIONAL STUDIO ENVIRONMENT
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnvironment = new RoomEnvironment();

  const environmentTarget = pmremGenerator.fromScene(
    roomEnvironment,
    0.04
  );

  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 1.0;

  roomEnvironment.dispose();
  pmremGenerator.dispose();

  // BALANCED STUDIO LIGHTING

  // Hemisphere Light
  const ambientLight = new THREE.HemisphereLight(
    0xffffff,
    0x657080,
    1.2
  );

  scene.add(ambientLight);

  // Main Key Light
  const keyLight = new THREE.DirectionalLight(
    0xffffff,
    2.0
  );

  keyLight.position.set(5, 8, 6);
  keyLight.castShadow = true;

  keyLight.shadow.mapSize.set(qualityProfile.shadowMapSize, qualityProfile.shadowMapSize);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.bias = -0.0001;

  scene.add(keyLight);

  // Soft Fill Light
  const fillLight = new THREE.DirectionalLight(
    0xc5ddff,
    1.0
  );

  fillLight.position.set(-6, 3, 5);
  scene.add(fillLight);

  // Back Rim Light
  const rimLight = new THREE.DirectionalLight(
    0xffffff,
    1.2
  );

  rimLight.position.set(0, 5, -7);
  scene.add(rimLight);

  // VIEWER GRID
  const gridHelper = new THREE.GridHelper(
    10,
    20,
    0x52647a,
    0x293747
  );

  gridHelper.position.y = -1.5;
  scene.add(gridHelper);

  // ORBIT CONTROLS
  const controls = new OrbitControls(
    camera,
    renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  controls.minDistance = 1.5;
  controls.maxDistance = 200;
  const previousTouchAction = renderer.domElement.style.touchAction;
  renderer.domElement.style.touchAction = "none";
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.5;

  let currentModel = null;
  let currentGltf = null;
  let baseModelScale = 1;
  let animationFrameId = null;
  let isDisposed = false;
  let loadRequestId = 0;

  // ANIMATION LOOP
  function animate() {
    if (isDisposed || document.hidden) {
      animationFrameId = null;
      return;
    }
    animationFrameId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
      return;
    }
    if (animationFrameId === null && !isDisposed) animate();
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  animate();

  // RESPONSIVE RESIZE
  const resizeObserver = new ResizeObserver(() => {
    if (isDisposed) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
  });

  resizeObserver.observe(container);

  // LOAD 3D MODEL
  function loadModel(url, callbacks = {}) {
    if (isDisposed) return Promise.reject(new Error("Viewer has been disposed"));
    if (typeof url !== "string" || !url.trim()) return Promise.reject(new Error("A model URL is required"));
    const requestId = ++loadRequestId;
    safeCallback(callbacks.onStart);
    return new Promise((resolve, reject) => {
      gltfLoader.load(url,
        (gltf) => {
          if (isDisposed || requestId !== loadRequestId) { disposeGltfResources(gltf); reject(new Error("Model load was superseded")); return; }
          const model = gltf.scene;
          if (!model) { const error = new Error("3D model scene not found"); safeCallback(callbacks.onError, error); reject(error); return; }
          model.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
          const box = new THREE.Box3().setFromObject(model);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          model.position.sub(center);
          const maxDimension = Math.max(size.x, size.y, size.z);
          baseModelScale = maxDimension > 0 ? 3 / maxDimension : 1;
          model.scale.setScalar(baseModelScale);
          if (currentModel) scene.remove(currentModel);
          if (currentGltf) disposeGltfResources(currentGltf);
          currentModel = model; currentGltf = gltf; scene.add(model);
          const scaledSize = size.clone().multiplyScalar(model.scale.x);
          const maxScaledDimension = Math.max(scaledSize.x, scaledSize.y, scaledSize.z);
          const distance = Math.max(maxScaledDimension * 2.2, 4);
          camera.position.set(distance, distance * 0.65, distance);
          camera.near = 0.01; camera.far = 1000; camera.updateProjectionMatrix();
          controls.target.set(0, 0, 0); controls.update();
          safeCallback(callbacks.onProgress, 1); safeCallback(callbacks.onLoad, gltf); resolve(gltf);
        },
        (progress) => { if (isDisposed || requestId !== loadRequestId) return; if (progress.total > 0) safeCallback(callbacks.onProgress, progress.loaded / progress.total); },
        (error) => { if (isDisposed || requestId !== loadRequestId) return; console.error("3D model loading failed:", error); safeCallback(callbacks.onError, error); reject(error instanceof Error ? error : new Error("3D model could not be loaded")); }
      );
    });
  }

  function applyStudioSettings(settings = {}) {
    const backgrounds = { dark: 0x101722, light: 0xe8edf4, neutral: 0xa7afb9 };
    const background = settings.background ?? "dark";
    const scale = Number(settings.scale ?? 1); const rotation = Number(settings.rotation ?? 0); const preset = settings.preset ?? "balanced";
    if (!Number.isFinite(scale) || scale < 0.1 || scale > 10) throw new Error("Invalid model scale");
    if (!Number.isFinite(rotation) || rotation < 0 || rotation > 360) throw new Error("Invalid model rotation");
    if (!Object.hasOwn(backgrounds, background)) throw new Error("Invalid scene background");
    if (!["draft", "balanced", "detail"].includes(preset)) throw new Error("Invalid quality preset");
    scene.background.setHex(backgrounds[background]);
    if (currentModel) { currentModel.scale.setScalar(baseModelScale * scale); currentModel.rotation.y = rotation * Math.PI / 180; }
    const ratio = preset === "draft" ? 1 : preset === "detail" ? 1.75 : 1.4;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityProfile.pixelRatioCap, ratio));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !lowMemoryDevice && preset !== "draft";
    return { background, scale, rotation, preset, modelLoaded: Boolean(currentModel) };
  }

  function resetView() { camera.position.set(4, 3, 5); controls.target.set(0, 0, 0); controls.update(); }
  function setInteractionEnabled(enabled) { controls.enabled = Boolean(enabled); return controls.enabled; }

  // VIEWER DISPOSAL
  function dispose() {
    if (isDisposed) return;

    isDisposed = true;
    loadRequestId++;

    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
    }

    resizeObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    renderer.domElement.style.touchAction = previousTouchAction;

    if (currentModel) {
      scene.remove(currentModel);
      currentModel = null;
    }

    if (currentGltf) {
      disposeGltfResources(currentGltf);
      currentGltf = null;
    }

    scene.remove(gridHelper);
    gridHelper.geometry.dispose();

    if (Array.isArray(gridHelper.material)) {
      gridHelper.material.forEach((material) => {
        material.dispose();
      });
    } else {
      gridHelper.material.dispose();
    }

    scene.environment = null;
    environmentTarget.dispose();

    controls.dispose();
    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();

    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    loadModel,
    applyStudioSettings,
    resetView,
    setInteractionEnabled,
    dispose
  };
}
