
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const gltfLoader = new GLTFLoader();

function disposeMaterial(material) {
  if (!material) return;

  const materials = Array.isArray(material)
    ? material
    : [material];

  for (const item of materials) {
    if (!item) continue;

    for (const key of Object.keys(item)) {
      const value = item[key];

      if (value && value.isTexture) {
        value.dispose();
      }
    }

    item.dispose();
  }
}

function disposeObject3D(object) {
  if (!object) return;

  object.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }

    if (child.material) {
      disposeMaterial(child.material);
    }
  });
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

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance"
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  renderer.shadowMap.enabled = true;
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

  keyLight.shadow.mapSize.set(1024, 1024);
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
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.5;

  let currentModel = null;
  let currentGltf = null;
  let animationFrameId = null;
  let isDisposed = false;
  let loadRequestId = 0;

  // ANIMATION LOOP
  function animate() {
    if (isDisposed) return;

    animationFrameId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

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
    if (isDisposed) return;

    const requestId = ++loadRequestId;

    safeCallback(callbacks.onStart);

    gltfLoader.load(
      url,

      (gltf) => {
        if (isDisposed || requestId !== loadRequestId) {
          disposeGltfResources(gltf);
          return;
        }

        const model = gltf.scene;

        if (!model) {
          safeCallback(
            callbacks.onError,
            new Error("3D model scene not found")
          );
          return;
        }

        // MODEL SHADOW SETTINGS
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        // MODEL BOUNDING BOX
        const box = new THREE.Box3().setFromObject(model);

        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());

        // CENTER MODEL
        model.position.sub(center);

        // SCALE MODEL
        const maxDimension = Math.max(
          size.x,
          size.y,
          size.z
        );

        if (maxDimension > 0) {
          const targetSize = 3;
          const scale = targetSize / maxDimension;

          model.scale.setScalar(scale);
        }

        // REMOVE PREVIOUS MODEL
        if (currentModel) {
          scene.remove(currentModel);
        }

        if (currentGltf) {
          disposeGltfResources(currentGltf);
        }

        currentModel = model;
        currentGltf = gltf;

        scene.add(model);

        // RESET CAMERA
        const scaledSize = size.clone().multiplyScalar(
          model.scale.x
        );

        const maxScaledDimension = Math.max(
          scaledSize.x,
          scaledSize.y,
          scaledSize.z
        );

        const distance = Math.max(
          maxScaledDimension * 2.2,
          4
        );

        camera.position.set(
          distance,
          distance * 0.65,
          distance
        );

        camera.near = 0.01;
        camera.far = 1000;
        camera.updateProjectionMatrix();

        controls.target.set(0, 0, 0);
        controls.update();

        safeCallback(callbacks.onProgress, 1);
        safeCallback(callbacks.onLoad, gltf);
      },

      (progress) => {
        if (isDisposed || requestId !== loadRequestId) {
          return;
        }

        if (progress.total > 0) {
          const percent = progress.loaded / progress.total;

          safeCallback(
            callbacks.onProgress,
            percent
          );
        }
      },

      (error) => {
        if (isDisposed || requestId !== loadRequestId) {
          return;
        }

        console.error("3D model loading failed:", error);

        safeCallback(callbacks.onError, error);
      }
    );
  }

  // VIEWER DISPOSAL
  function dispose() {
    if (isDisposed) return;

    isDisposed = true;
    loadRequestId++;

    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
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
