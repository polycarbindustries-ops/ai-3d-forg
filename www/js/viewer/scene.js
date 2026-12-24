
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const gltfLoader = new GLTFLoader();

const TEXTURE_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "emissiveMap",
  "aoMap",
  "alphaMap",
  "bumpMap",
  "displacementMap",
  "lightMap",
  "envMap",
  "specularMap",
  "clearcoatMap",
  "clearcoatNormalMap",
  "clearcoatRoughnessMap",
  "iridescenceMap",
  "iridescenceThicknessMap",
  "sheenColorMap",
  "sheenRoughnessMap",
  "transmissionMap",
  "thicknessMap"
];

function disposeMaterial(material, materials, textures) {
  if (!material || materials.has(material)) return;

  materials.add(material);

  for (const key of TEXTURE_KEYS) {
    const texture = material[key];

    if (
      texture &&
      texture.isTexture &&
      !textures.has(texture)
    ) {
      textures.add(texture);
      texture.dispose();
    }
  }

  if (material.uniforms) {
    for (const uniform of Object.values(material.uniforms)) {
      const value = uniform?.value;

      if (value?.isTexture && !textures.has(value)) {
        textures.add(value);
        value.dispose();
      }
    }
  }

  material.dispose();
}

function disposeObject3D(
  object,
  geometries = new Set(),
  materials = new Set(),
  textures = new Set()
) {
  if (!object) return;

  object.traverse((child) => {
    if (child.geometry && !geometries.has(child.geometry)) {
      geometries.add(child.geometry);
      child.geometry.dispose();
    }

    if (Array.isArray(child.material)) {
      for (const material of child.material) {
        disposeMaterial(material, materials, textures);
      }
    } else {
      disposeMaterial(child.material, materials, textures);
    }

    if (child.skeleton && typeof child.skeleton.dispose === "function") {
      child.skeleton.dispose();
    }
  });
}

function disposeGltfResources(gltf) {
  if (!gltf) return;

  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const scenes = new Set();

  if (gltf.scene) {
    scenes.add(gltf.scene);
  }

  if (Array.isArray(gltf.scenes)) {
    for (const extraScene of gltf.scenes) {
      if (extraScene) scenes.add(extraScene);
    }
  }

  for (const modelScene of scenes) {
    disposeObject3D(
      modelScene,
      geometries,
      materials,
      textures
    );
  }
}

function safeCallback(callback, value) {
  if (typeof callback !== "function") return;

  try {
    callback(value);
  } catch (error) {
    console.error("Viewer callback error:", error);
  }
}

export function initViewer(container) {
  if (!container) {
    throw new Error("Viewer container not found.");
  }

  let isDisposed = false;
  let animationFrameId = null;
  let currentModel = null;
  let currentGltf = null;
  let activeLoadId = 0;

  const pendingRequests = new Map();

  const initialWidth = container.clientWidth || 320;
  const initialHeight = container.clientHeight || 300;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#111d30");

  const camera = new THREE.PerspectiveCamera(
    45,
    initialWidth / initialHeight,
    0.1,
    1000
  );

  camera.position.set(4, 3, 6);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance"
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setSize(initialWidth, initialHeight);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(
    camera,
    renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.5;

  controls.target.set(0, 0, 0);
  controls.update();

  const ambientLight = new THREE.HemisphereLight(
    0xffffff,
    0x304050,
    2
  );

  scene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(
    0xffffff,
    3
  );

  directionalLight.position.set(5, 8, 5);
  scene.add(directionalLight);

  const gridHelper = new THREE.GridHelper(
    10,
    20,
    0x287fc0,
    0x263b55
  );

  scene.add(gridHelper);

  function animate() {
    if (isDisposed) return;

    animationFrameId = requestAnimationFrame(animate);

    controls.update();
    renderer.render(scene, camera);
  }

  animate();

  const resizeObserver = new ResizeObserver(() => {
    if (isDisposed) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.setSize(width, height);
  });

  resizeObserver.observe(container);

  function rejectRequest(requestId, error) {
    const request = pendingRequests.get(requestId);

    if (!request) return;

    pendingRequests.delete(requestId);

    safeCallback(request.onError, error);
    request.reject(error);
  }

  function cancelOlderRequests(newRequestId) {
    for (const requestId of pendingRequests.keys()) {
      if (requestId !== newRequestId) {
        rejectRequest(
          requestId,
          new Error("Model loading cancelled by a newer request.")
        );
      }
    }
  }

  function loadModel(url, callbacks = {}) {
    return new Promise((resolve, reject) => {
      if (isDisposed) {
        reject(new Error("Viewer has been disposed."));
        return;
      }

      if (
        typeof url !== "string" ||
        url.trim().length === 0
      ) {
        reject(new Error("Invalid model URL."));
        return;
      }

      const requestId = ++activeLoadId;

      pendingRequests.set(requestId, {
        resolve,
        reject,
        onProgress: callbacks.onProgress,
        onLoad: callbacks.onLoad,
        onError: callbacks.onError
      });

      cancelOlderRequests(requestId);

      try {
        gltfLoader.load(
          url,

          (gltf) => {
            if (
              isDisposed ||
              requestId !== activeLoadId ||
              !pendingRequests.has(requestId)
            ) {
              disposeGltfResources(gltf);
              return;
            }

            try {
              const model = gltf.scene;

              if (!model) {
                throw new Error("GLB contains no main scene.");
              }

              const initialBox = new THREE.Box3().setFromObject(model);

              if (initialBox.isEmpty()) {
                throw new Error("GLB model contains no visible geometry.");
              }

              const initialSize = initialBox.getSize(
                new THREE.Vector3()
              );

              const maxDimension = Math.max(
                initialSize.x,
                initialSize.y,
                initialSize.z
              );

              if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
                throw new Error("Invalid model dimensions.");
              }

              const scale = 3 / maxDimension;

              model.scale.multiplyScalar(scale);
              model.updateMatrixWorld(true);

              const scaledBox = new THREE.Box3().setFromObject(model);

              const center = scaledBox.getCenter(
                new THREE.Vector3()
              );

              model.position.sub(center);
              model.updateMatrixWorld(true);

              if (currentModel) {
                scene.remove(currentModel);
              }

              if (currentGltf) {
                disposeGltfResources(currentGltf);
              }

              scene.add(model);

              currentModel = model;
              currentGltf = gltf;

              camera.position.set(4, 3, 6);
              controls.target.set(0, 0, 0);
              controls.update();

              const request = pendingRequests.get(requestId);

              pendingRequests.delete(requestId);

              safeCallback(request?.onLoad, gltf);
              resolve(gltf);

            } catch (error) {
              disposeGltfResources(gltf);
              rejectRequest(requestId, error);
            }
          },

          (progressEvent) => {
            const request = pendingRequests.get(requestId);

            if (
              !request ||
              isDisposed ||
              requestId !== activeLoadId
            ) {
              return;
            }

            safeCallback(request.onProgress, progressEvent);
          },

          (error) => {
            if (!pendingRequests.has(requestId)) return;

            const loadError = error instanceof Error
              ? error
              : new Error("GLB loading failed.");

            console.error("GLB loading failed:", loadError);

            rejectRequest(requestId, loadError);
          }
        );

      } catch (error) {
        rejectRequest(requestId, error);
      }
    });
  }

  function dispose() {
    if (isDisposed) return;

    isDisposed = true;
    activeLoadId++;

    for (const requestId of pendingRequests.keys()) {
      rejectRequest(
        requestId,
        new Error("Viewer disposed during model loading.")
      );
    }

    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }

    resizeObserver.disconnect();

    if (currentModel) {
      scene.remove(currentModel);
      currentModel = null;
    }

    if (currentGltf) {
      disposeGltfResources(currentGltf);
      currentGltf = null;
    }

    disposeObject3D(gridHelper);

    controls.dispose();

    scene.clear();

    renderer.renderLists.dispose();
    renderer.dispose();

    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    loadModel,
    dispose
  };
}
