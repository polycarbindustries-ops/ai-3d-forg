import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BOARD_CONFIG, getPowerTile, isSafeTile } from "./boardConfig.js";
import { boardToWorld, getPawnAsset, getPawnHomeWorldPosition, getPathWorldPosition, PAWN_ASSET_MAP, BOARD_TILE_SIZE, getCameraFraming, getSceneQualityProfile, BOARD_READABILITY_RULES, loadSceneAssetWithFallback, loadCrownCaveAssetWithFallback, CROWN_CAVE_LAYOUT, CROWN_CAVE_LIGHTING } from "./sceneConfig.js";
import { getPawnHeadingAngle, getActiveTurnPulse, getVictoryCelebrationState } from "./junglePolish.js";
import { createCleanupRegistry } from "./junglePerfUx.js";
import { getPawnIdleFrame, getPawnMotionPhase } from "./pawnMotion.js";
import { createContinuousPawnPath, getPawnPathFrame, getAnimalGaitFrame, createPawnClipAdapter } from "./animalLocomotion.js";
import { getCaptureTimeline, getCaptureCameraFrame, getCaptureAnimationElapsed } from "./captureCinematics.js";

const PALETTE = { amber: 0xe5a52f, jade: 0x2fbd78, azure: 0x398be8, crimson: 0xe65a4e };
const GAME_ASSET_BASE_URL = new URL(import.meta.env.BASE_URL, window.location.origin);
const GLB_ASSET_URLS = Object.freeze({
  lion: new URL("assets/jungle-ludo/lion.glb", GAME_ASSET_BASE_URL).href,
  snake: new URL("assets/jungle-ludo/snake.glb", GAME_ASSET_BASE_URL).href,
  monkey: new URL("assets/jungle-ludo/monkey.glb", GAME_ASSET_BASE_URL).href,
  turtle: new URL("assets/jungle-ludo/turtle.glb", GAME_ASSET_BASE_URL).href,
  fox: new URL("assets/jungle-ludo/fox.glb", GAME_ASSET_BASE_URL).href,
  rat: new URL("assets/jungle-ludo/rat.glb", GAME_ASSET_BASE_URL).href,
  jungle_tree: new URL("assets/jungle-ludo/jungle_tree.glb", GAME_ASSET_BASE_URL).href,
  wooden_dice: new URL("assets/jungle-ludo/wooden_dice.glb", GAME_ASSET_BASE_URL).href,
  pedestal: new URL("assets/jungle-ludo/pedestal.glb", GAME_ASSET_BASE_URL).href
});
const loader = new GLTFLoader();

function assetUrl(kind) {
  const mapping = getPawnAsset(kind);
  return mapping.file ? GLB_ASSET_URLS[kind] ?? null : null;
}

function makeFallback(kind) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: kind === "tree" ? 0x347b42 : kind === "snake" ? 0x55a65d : 0xc28c52, roughness: 0.82 });
  if (kind === "tree") {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.2, 7), new THREE.MeshStandardMaterial({ color: 0x76502d }));
    trunk.position.y = 0.6; group.add(trunk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), material); crown.position.y = 1.45; group.add(crown);
  } else if (kind === "dice") {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), new THREE.MeshStandardMaterial({ color: 0xb8874d, roughness: 0.7 }));
    cube.position.y = 0.24; group.add(cube);
  } else {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.35, 12), material); base.position.y = 0.2; group.add(base);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), material); head.position.set(0, 0.48, 0); group.add(head);
    if (kind === "lion" || kind === "fox") {
      const ears = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 7), material);
      ears.position.set(0.12, 0.67, 0); group.add(ears);
    }
  }
  group.traverse(item => { if (item.isMesh) { item.castShadow = true; item.receiveShadow = true; } });
  return group;
}

function addRing(scene, point, color, radius = 0.24) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.035, 8, 32),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.4 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(new THREE.Vector3(point.x, 0.11, point.z));
  scene.add(ring);
  return ring;
}

export function createJungleScene(container, { onAssetFallback = () => {}, onPawnSelect = () => {}, quality = "balanced" } = {}) {
  if (!container) throw new Error("Jungle scene container is required");
  const qualityProfile = getSceneQualityProfile(quality);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b3024);
  scene.fog = new THREE.FogExp2(0x38513a, 0.018);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(9.5, 12.5, 10.5);
  const renderer = new THREE.WebGLRenderer({ antialias: qualityProfile.antialias, alpha: false, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityProfile.pixelRatioCap));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = qualityProfile.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0x9bd7a1, 0x243322, 1.45));
  const sun = new THREE.DirectionalLight(0xffd28a, 2.6);
  sun.position.set(-6, 13, 8); sun.castShadow = qualityProfile.shadows;
  if (qualityProfile.shadows) sun.shadow.mapSize.set(qualityProfile.shadowMapSize, qualityProfile.shadowMapSize);
  sun.shadow.camera.left = -9; sun.shadow.camera.right = 9; sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x7dbd9a, 0.65); fill.position.set(8, 5, -7); scene.add(fill);

  const board = new THREE.Group(); scene.add(board);
  const legalHighlights = new THREE.Group(); scene.add(legalHighlights);
  const powerRings = [];
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.45, 0.5, 8.45), new THREE.MeshStandardMaterial({ color: 0x36533a, roughness: 0.9 }));
  base.position.y = -0.28; base.receiveShadow = true; board.add(base);
  const top = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.14, 8.1), new THREE.MeshStandardMaterial({ color: 0x9a7547, roughness: 0.92 }));
  top.position.y = 0.02; top.receiveShadow = true; board.add(top);

  const tileGeometry = new THREE.BoxGeometry(BOARD_TILE_SIZE, 0.13, BOARD_TILE_SIZE);
  const pathMaterials = Object.fromEntries(Object.entries(BOARD_READABILITY_RULES).map(([kind, style]) => [kind, new THREE.MeshStandardMaterial(style)]));
  BOARD_CONFIG.path.forEach(point => {
    const globalIndex = point.index;
    const power = getPowerTile(globalIndex);
    const material = power?.type === "boost" ? pathMaterials.boost : power?.type === "swap" ? pathMaterials.swap : isSafeTile(globalIndex) ? pathMaterials.safe : pathMaterials.normal;
    const tile = new THREE.Mesh(tileGeometry, material);
    const position = boardToWorld(point, 0.13); tile.position.set(position.x, position.y, position.z);
    tile.receiveShadow = true; tile.castShadow = true; board.add(tile);
    if (power) { const ring = addRing(board, position, power.type === "boost" ? 0xffd44f : 0xb99aff, 0.22); powerRings.push(ring); }
    else if (isSafeTile(globalIndex)) addRing(board, position, 0x67e5b0, 0.2);
  });

  const homeColors = Object.entries(BOARD_CONFIG.homeStretches);
  homeColors.forEach(([playerId, points]) => points.forEach(point => {
    const p = boardToWorld(point, 0.15);
    const tile = new THREE.Mesh(tileGeometry, new THREE.MeshStandardMaterial({ color: PALETTE[playerId], roughness: 0.72 }));
    tile.position.set(p.x, p.y, p.z); tile.receiveShadow = true; board.add(tile);
  }));

  const cave = new THREE.Mesh(
    new THREE.CylinderGeometry(CROWN_CAVE_LAYOUT.baseTopRadius, CROWN_CAVE_LAYOUT.baseBottomRadius, CROWN_CAVE_LAYOUT.baseHeight, 12),
    new THREE.MeshStandardMaterial({ color: 0x514d42, roughness: 1 })
  );
  cave.position.set(CROWN_CAVE_LAYOUT.centerX, CROWN_CAVE_LAYOUT.baseCenterY, CROWN_CAVE_LAYOUT.centerZ);
  cave.castShadow = true; board.add(cave);
  const caveOpening = new THREE.Mesh(
    new THREE.TorusGeometry(CROWN_CAVE_LAYOUT.entranceRadius, CROWN_CAVE_LAYOUT.entranceTubeRadius, 12, 48),
    new THREE.MeshStandardMaterial(CROWN_CAVE_LIGHTING.entrance)
  );
  caveOpening.position.set(CROWN_CAVE_LAYOUT.centerX, CROWN_CAVE_LAYOUT.entranceY, CROWN_CAVE_LAYOUT.centerZ);
  caveOpening.rotation.x = Math.PI / 2; board.add(caveOpening);
  const crownGroup = new THREE.Group();
  crownGroup.position.set(CROWN_CAVE_LAYOUT.centerX, CROWN_CAVE_LAYOUT.crownY, CROWN_CAVE_LAYOUT.centerZ);
  board.add(crownGroup);
  const crownMat = new THREE.MeshStandardMaterial(CROWN_CAVE_LIGHTING.crown);
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(CROWN_CAVE_LAYOUT.crownBandRadius, CROWN_CAVE_LAYOUT.crownBandTubeRadius, 8, 32), crownMat);
  crownBand.rotation.x = Math.PI / 2; crownGroup.add(crownBand);
  for (let i = 0; i < CROWN_CAVE_LAYOUT.crownSpikeCount; i += 1) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(CROWN_CAVE_LAYOUT.crownSpikeRadius, CROWN_CAVE_LAYOUT.crownSpikeHeight, 6), crownMat);
    const angle = i / CROWN_CAVE_LAYOUT.crownSpikeCount * Math.PI * 2;
    spike.position.set(Math.cos(angle) * CROWN_CAVE_LAYOUT.crownBandRadius * 0.9, CROWN_CAVE_LAYOUT.crownSpikeHeight * 0.64, Math.sin(angle) * CROWN_CAVE_LAYOUT.crownBandRadius * 0.9);
    crownGroup.add(spike);
  }
  const runeMat = new THREE.MeshStandardMaterial(CROWN_CAVE_LIGHTING.runes);
  for (let i = 0; i < CROWN_CAVE_LAYOUT.runeCount; i += 1) {
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(CROWN_CAVE_LAYOUT.runeRadius, 0), runeMat);
    const angle = i / CROWN_CAVE_LAYOUT.runeCount * Math.PI * 2;
    rune.position.set(
      CROWN_CAVE_LAYOUT.centerX + Math.cos(angle) * CROWN_CAVE_LAYOUT.runeOrbitRadius,
      CROWN_CAVE_LAYOUT.runeY,
      CROWN_CAVE_LAYOUT.centerZ + Math.sin(angle) * CROWN_CAVE_LAYOUT.runeOrbitRadius
    );
    board.add(rune);
  }

  const fireflyGeometry = new THREE.BufferGeometry();
  const fireflyPositions = new Float32Array(qualityProfile.fireflyCount * 3);
  for (let i = 0; i < qualityProfile.fireflyCount; i += 1) {
    fireflyPositions[i * 3] = (Math.random() - 0.5) * 7;
    fireflyPositions[i * 3 + 1] = 0.5 + Math.random() * 2.2;
    fireflyPositions[i * 3 + 2] = (Math.random() - 0.5) * 7;
  }
  fireflyGeometry.setAttribute("position", new THREE.BufferAttribute(fireflyPositions, 3));
  const fireflies = new THREE.Points(fireflyGeometry, new THREE.PointsMaterial({ color: 0xd8ff92, size: 0.075, transparent: true, opacity: 0.85 }));
  scene.add(fireflies);

  const props = new THREE.Group(); board.add(props);
  const decorativePawns = new THREE.Group(); board.add(decorativePawns);

  const pawnRoot = new THREE.Group(); scene.add(pawnRoot);
  const pawnObjects = new Map();
  const pawnTemplates = new Map();
  const pawnClipSets = new Map();
  const pawnKinds = [...new Set(BOARD_CONFIG.players.map(player => player.species)), "fox", "rat", "jungle_tree", "wooden_dice", "pedestal"];
  const fallbackKinds = new Set();
  const assetPromises = pawnKinds.map(async kind => {
    const url = assetUrl(kind);
    const reportFallback = error => { fallbackKinds.add(kind); onAssetFallback(kind, error); };
    const asset = kind === "pedestal"
      ? await loadCrownCaveAssetWithFallback(
        "central-pedestal",
        () => loader.loadAsync(url),
        fallbackKey => makeFallback(fallbackKey),
        reportFallback
      )
      : await loadSceneAssetWithFallback(
        () => loader.loadAsync(url),
        () => makeFallback(getPawnAsset(kind).fallback),
        reportFallback
      );
    pawnTemplates.set(kind, asset?.scene ?? asset);
    pawnClipSets.set(kind, Array.isArray(asset?.animations) ? asset.animations : []);
  });
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
  let selected = null; let disposed = false; let contextLost = false; let frame = 0; let resizeObserver = null;
  let frameCount = 0;
  const transientTimers = new Set();
  const transientDust = new Set();
  let defaultFov = camera.fov;
  let cameraPulseUntil = 0;
  let cameraPulseStrength = 0;
  let captureCinematic = null;
  let captureFastPlay = quality === "low";
  const cameraHome = new THREE.Vector3(9.5,12.5,10.5), cameraHomeTarget = new THREE.Vector3(0,0,0);
  const cameraFocusTarget = new THREE.Vector3(0,0,0);
  const animations = new Map();
  let legalPawnIds = new Set();
  let victoryActive = false;
  let victoryStartedAt = 0;
  let victoryParticles = null;
  let victoryParticlePositions = null;
  let victoryParticleVelocities = [];

  function getTokenPosition(playerId, token) {
    const player = BOARD_CONFIG.players.find(item => item.id === playerId);
    if (token.progress < 0) return getPawnHomeWorldPosition(playerId, Number(token.id.split("-").at(-1)) - 1);
    if (token.progress <= 51) {
      const index = BOARD_CONFIG.getGlobalTileIndex(playerId, token.progress);
      return getPathWorldPosition(index, 0.34);
    }
    const home = BOARD_CONFIG.homeStretches[player.home];
    const point = home[Math.min(5, token.progress - 52)];
    return boardToWorld(point, 0.34);
  }

  function getTokenHeading(playerId, token) {
    const player = BOARD_CONFIG.players.find(item => item.id === playerId);
    if (!player || token.progress < 0) return 0;
    const current = getTokenPosition(playerId, token);
    let next = current;
    if (token.progress < 51) {
      const nextIndex = BOARD_CONFIG.getGlobalTileIndex(playerId, token.progress + 1);
      next = getPathWorldPosition(nextIndex, 0.34);
    } else if (token.progress === 51) {
      next = boardToWorld(BOARD_CONFIG.homeStretches[player.home][0], 0.34);
    } else {
      const home = BOARD_CONFIG.homeStretches[player.home];
      const nextIndex = Math.min(5, token.progress - 51);
      next = boardToWorld(home[nextIndex], 0.34);
    }
    return getPawnHeadingAngle(current, next);
  }

  function ensurePawn(playerId, token) {
    if (pawnObjects.has(token.id)) return pawnObjects.get(token.id);
    const kind = BOARD_CONFIG.players.find(player => player.id === playerId).species;
    const template = pawnTemplates.get(kind) ?? makeFallback(kind);
    const object = template.clone(true);
    object.scale.setScalar(0.34);
    object.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    object.userData.tokenId = token.id; object.userData.playerId = playerId;
    object.userData.baseScale = 0.34; object.userData.motionPhase = getPawnMotionPhase(token.id);
    object.userData.species = kind;
    object.userData.clipAdapter = createPawnClipAdapter(object, pawnClipSets.get(kind) ?? []);
    const headMotionNodes = [];
    object.traverse(child => {
      if (child !== object && /(head|ear|tail)/i.test(child.name || "")) {
        child.userData.pawnMotionBaseY = child.position.y;
        child.userData.pawnMotionBaseRotationX = child.rotation.x;
        headMotionNodes.push(child);
      }
    });
    object.userData.headMotionNodes = headMotionNodes;
    pawnRoot.add(object); pawnObjects.set(token.id, object);
    return object;
  }

  function updateGame(game, legalMoves = []) {
    legalPawnIds = new Set(legalMoves);
    if (game.status === "won" && !victoryActive) startVictoryBurst();
    if (game.status !== "won") victoryActive = false;
    game.players.forEach(player => player.tokens.forEach(token => {
      const pawn = ensurePawn(player.id, token);
      const target = getTokenPosition(player.id, token);
      if (!animations.has(token.id)) pawn.position.set(target.x, target.y, target.z);
      pawn.userData.baseY = target.y;
      pawn.rotation.y = getTokenHeading(player.id, token);
      pawn.userData.finished = token.finished;
    }));
    pawnRoot.children.forEach(object => {
      const playerId = object.userData.playerId;
      const isCurrent = BOARD_CONFIG.players[game.turnIndex]?.id === playerId;
      object.scale.setScalar(isCurrent && object.userData.tokenId === selected ? 0.42 : 0.34);
    });
    while (legalHighlights.children.length) {
      const marker = legalHighlights.children[0];
      legalHighlights.remove(marker);
      marker.geometry?.dispose();
      marker.material?.dispose();
    }
    legalMoves.forEach(tokenId => {
      const pawn = pawnObjects.get(tokenId);
      if (!pawn) return;
      const marker = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.045, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xf2d16d, emissive: 0x9b6b18, emissiveIntensity: 0.9 })
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(pawn.position.x, 0.13, pawn.position.z);
      legalHighlights.add(marker);
    });
  }

  function animatePawn(tokenId, target, pathPoints = []) {
    const pawn = pawnObjects.get(tokenId);
    if (!pawn || !target) return;
    const start = pawn.position.clone(), end = new THREE.Vector3(target.x, target.y ?? 0.34, target.z);
    const points = [start, ...(Array.isArray(pathPoints) ? pathPoints : []).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.z)).map(p => new THREE.Vector3(p.x,p.y??0.34,p.z)), end];
    const path = createContinuousPawnPath(points), species = pawn.userData.species ?? "lion";
    const duration = Math.max(620,Math.min(2600,path.length*(species==="turtle"?1550:species==="monkey"?760:980)));
    pawn.userData.clipAdapter?.setState(path.length>2.5?"run":"walk",{blend:.18,speed:Math.max(.65,Math.min(2.2,path.length/1.8))});
    animations.set(tokenId,{curve:path.curve,length:path.length,started:performance.now(),duration,kind:"move",species,startY:start.y,endY:end.y});
  }

  function animateCapture(tokenId, attackerSpecies = "lion", attackerTokenId = null) {
    const pawn=pawnObjects.get(tokenId); if(!pawn)return;
    const start=pawn.position.clone(),playerId=pawn.userData.playerId,index=Number(tokenId.split("-").at(-1))-1,base=getPawnHomeWorldPosition(playerId,index),end=new THREE.Vector3(base.x,base.y,base.z),mid=start.clone().lerp(end,.5);mid.y+=.62;
    const curve=createContinuousPawnPath([start,mid,end]).curve;
    pawn.userData.clipAdapter?.setState("captured",{blend:.1,speed:1.1});
    animations.set(tokenId,{curve,started:performance.now(),duration:captureFastPlay?360:880,kind:"capture",species:pawn.userData.species??"lion",startY:start.y,endY:end.y});
    const attacker=attackerTokenId?pawnObjects.get(attackerTokenId):null;
    if(attacker){const a=attacker.position.clone(),b=start.clone();const attackCurve=createContinuousPawnPath([a,a.clone().lerp(b,.32),b]).curve;attacker.userData.clipAdapter?.setState("attack",{blend:.08,speed:1.2});animations.set(attackerTokenId,{curve:attackCurve,started:performance.now(),duration:captureFastPlay?300:680,kind:"capture-attacker",species:attackerSpecies,startY:a.y,endY:b.y});}
    captureCinematic={started:performance.now(),duration:captureFastPlay?380:1180,focus:start.clone(),hitStopMs:captureFastPlay?0:200};
    const count=qualityProfile.fireflyCount<20?12:26,points=Array.from({length:count},(_,i)=>{const angle=i/count*Math.PI*2,r=.24+(i%4)*.06;return new THREE.Vector3(start.x+Math.cos(angle)*r,.18+(i%5)*.09,start.z+Math.sin(angle)*r);});
    const color=attackerSpecies==="fox"?0xe5a52f:attackerSpecies==="turtle"?0x75c7b2:attackerSpecies==="monkey"?0x8bbd68:0xc7b18a;
    const burst=new THREE.Points(new THREE.BufferGeometry().setFromPoints(points),new THREE.PointsMaterial({color,size:.075,transparent:true,opacity:.9,depthWrite:false}));scene.add(burst);transientDust.add(burst);
    const timer=window.setTimeout(()=>{scene.remove(burst);burst.geometry.dispose();burst.material.dispose();transientDust.delete(burst);transientTimers.delete(timer);},captureFastPlay?420:1250);transientTimers.add(timer);
  }
  function setCaptureFastPlay(enabled){captureFastPlay=Boolean(enabled)||quality==="low";return captureFastPlay;}

  function startVictoryBurst() {
    if (victoryActive) return;
    victoryActive = true;
    victoryStartedAt = performance.now();
    const count = 56;
    victoryParticlePositions = new Float32Array(count * 3);
    victoryParticleVelocities = [];
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 0.55 + (i % 7) * 0.12;
      victoryParticlePositions[i * 3] = Math.cos(angle) * 0.16;
      victoryParticlePositions[i * 3 + 1] = 0.08;
      victoryParticlePositions[i * 3 + 2] = Math.sin(angle) * 0.16;
      victoryParticleVelocities.push({ x: Math.cos(angle) * speed, y: 0.65 + (i % 5) * 0.12, z: Math.sin(angle) * speed });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(victoryParticlePositions, 3));
    const material = new THREE.PointsMaterial({ color: 0xffd76a, size: 0.12, transparent: true, opacity: 0.95, depthWrite: false });
    victoryParticles = new THREE.Points(geometry, material);
    victoryParticles.position.set(0, 0.95, 0);
    board.add(victoryParticles);
  }

  function onPointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pawnRoot.children, true);
    const pawn = hits.map(hit => { let object = hit.object; while (object && !object.userData.tokenId) object = object.parent; return object; }).find(Boolean);
    if (pawn) { selected = pawn.userData.tokenId; onPawnSelect(selected, pawn.userData.playerId); }
  }
  renderer.domElement.addEventListener("pointerdown", onPointer);
  cleanupRegistry.add(() => renderer.domElement.removeEventListener("pointerdown", onPointer));
  function onContextLost(event) {
    event.preventDefault();
    if (disposed) return;
    contextLost = true;
    cancelAnimationFrame(frame);
  }
  function onContextRestored() {
    if (disposed) return;
    contextLost = false;
    renderer.resetState();
    resize();
    frame = requestAnimationFrame(animate);
  }
  renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);
  renderer.domElement.addEventListener("webglcontextrestored", onContextRestored, false);

  function resize() {
    const width = Math.max(1, container.clientWidth); const height = Math.max(1, container.clientHeight);
    camera.aspect = width / height;
    const framing = getCameraFraming(camera.aspect);
    defaultFov = framing.fov;
    camera.fov = defaultFov;
    camera.position.set(9.5 * framing.distanceScale, 12.5 * framing.distanceScale, 10.5 * framing.distanceScale);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityProfile.pixelRatioCap)); renderer.setSize(width, height, false);
  }
  resize();
  resizeObserver = new ResizeObserver(resize); resizeObserver.observe(container);
  cleanupRegistry.add(() => resizeObserver?.disconnect());
  const clock = new THREE.Clock();
  function animate() {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    const pulseRemaining = Math.max(0, cameraPulseUntil - performance.now());
    if(captureCinematic){const t=Math.min(1,(performance.now()-captureCinematic.started)/captureCinematic.duration),f=getCaptureCameraFrame(t,{focus:captureCinematic.focus,origin:cameraHome,hitStopMs:captureCinematic.hitStopMs});camera.position.set(f.position.x+f.shake,f.position.y,f.position.z);cameraFocusTarget.set(f.lookAt.x,f.lookAt.y,f.lookAt.z);camera.lookAt(cameraFocusTarget);scene.fog.density=.018*(1-.22*f.zoom);if(t>=1){captureCinematic=null;camera.position.copy(cameraHome);cameraFocusTarget.copy(cameraHomeTarget);camera.lookAt(cameraHomeTarget);scene.fog.density=.018;}}
    const pulse = pulseRemaining > 0 ? Math.sin((1 - pulseRemaining / 520) * Math.PI) * cameraPulseStrength : 0;
    camera.fov = defaultFov - pulse * 3.2;
    camera.updateProjectionMatrix();
    const victoryState = getVictoryCelebrationState(victoryActive, victoryActive ? (performance.now() - victoryStartedAt) / 1000 : 0);
    crownGroup.rotation.y = elapsed * 0.48 * victoryState.crownSpinMultiplier;
    crownGroup.position.y = CROWN_CAVE_LAYOUT.crownY + Math.sin(elapsed * 1.8) * 0.06;
    fireflies.rotation.y = elapsed * 0.04;
    powerRings.forEach((ring, index) => {
      const pulse = getActiveTurnPulse(elapsed * 0.72 + index * 0.13);
      ring.scale.setScalar(1 + pulse * 0.18);
      ring.material.emissiveIntensity = 0.85 + pulse * 1.1;
    });
    animations.forEach((animation, tokenId) => {
      const pawn = pawnObjects.get(tokenId); if (!pawn) { animations.delete(tokenId); return; }
      const animationNow=performance.now();
      const progress = Math.min(1, getCaptureAnimationElapsed(animationNow,animation.started,captureCinematic) / animation.duration);
      const eased = progress < .16 ? .16 * (progress/.16) * (progress/.16) * (3-2*(progress/.16)) : progress > .84 ? .84+.16*((progress-.84)/.16)*((progress-.84)/.16)*(3-2*((progress-.84)/.16)) : progress;
      const baseScale = pawn.userData.baseScale ?? .34, frame = getPawnPathFrame(animation.curve,eased);
      const gait = getAnimalGaitFrame(animation.species,elapsed,(animation.length??1)*eased,animation.kind!=="capture",1);
      const captureFrame = animation.kind.startsWith("capture") ? getCaptureTimeline(animation.species,progress) : null;
      pawn.userData.clipAdapter?.update(delta);
      pawn.position.copy(frame.position); pawn.position.y=(animation.startY??.34)+((animation.endY??.34)-(animation.startY??.34))*eased+gait.bob+(captureFrame?.arc??0);
      const yawDelta = THREE.MathUtils.euclideanModulo(frame.heading-pawn.rotation.y+Math.PI,Math.PI*2)-Math.PI;
      pawn.rotation.y += yawDelta; pawn.rotation.z=frame.bank+gait.roll+(captureFrame?.shake??0); pawn.rotation.x=gait.pitch;
      pawn.scale.set(baseScale*(1+gait.breathing),baseScale*(1-Math.abs(gait.pitch)*.16),baseScale*(1+gait.breathing));
      if(progress>=1){pawn.scale.setScalar(baseScale);pawn.rotation.x=0;pawn.rotation.z=0;pawn.userData.clipAdapter?.setState("idle",{blend:.22});animations.delete(tokenId);}
    });
    pawnRoot.children.forEach(pawn => {
      const tokenId = pawn.userData.tokenId;
      if (animations.has(tokenId)) return;
      const phase = pawn.userData.motionPhase ?? 0, baseY = pawn.userData.baseY ?? pawn.position.y;
      const idle = getPawnIdleFrame(elapsed, phase, baseY, selected === tokenId ? 0.42 : 0.34);
      const gait = getAnimalGaitFrame(pawn.userData.species ?? "lion", elapsed, 0, false);
      pawn.userData.clipAdapter?.update(delta);
      pawn.position.y = idle.y + gait.breathing; pawn.rotation.z = idle.rotationZ + gait.roll;
      pawn.rotation.x = gait.pitch;
      for (const node of pawn.userData.headMotionNodes ?? []) {
        node.position.y = node.userData.pawnMotionBaseY + idle.headBob;
        node.rotation.x = node.userData.pawnMotionBaseRotationX + idle.headTilt + (/(tail)/i.test(node.name || "") ? gait.tail : gait.head);
      }
      if (legalPawnIds.has(tokenId)) {
        const pulse = getActiveTurnPulse(elapsed * 0.62 + phase);
        pawn.position.y += 0.035 + pulse * 0.055;
        pawn.scale.set(idle.scaleX, idle.scaleY + pulse * 0.018, idle.scaleZ);
      } else pawn.scale.set(idle.scaleX, idle.scaleY, idle.scaleZ);
    });
    legalHighlights.children.forEach((marker, index) => {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2 + index * 0.35);
      marker.scale.setScalar(1 + pulse * 0.075); marker.material.emissiveIntensity = 0.65 + pulse * 0.8;
    });
    if (victoryParticles && victoryParticlePositions && rawDelta <= 0.04 && frameCount % 2 === 0) {
      const age = (performance.now() - victoryStartedAt) / 1000;
      for (let i = 0; i < victoryParticleVelocities.length; i += 1) {
        const velocity = victoryParticleVelocities[i];
        const offset = i * 3;
        victoryParticlePositions[offset] += velocity.x * delta;
        victoryParticlePositions[offset + 1] += velocity.y * delta - 0.42 * delta * delta;
        victoryParticlePositions[offset + 2] += velocity.z * delta;
        velocity.y -= 0.84 * delta;
      }
      victoryParticles.geometry.attributes.position.needsUpdate = true;
      victoryParticles.material.opacity = Math.max(0, 1 - age / 2.4);
      if (age >= 2.4) {
        board.remove(victoryParticles);
        victoryParticles.geometry.dispose();
        victoryParticles.material.dispose();
        victoryParticles = null;
        victoryParticlePositions = null;
        victoryParticleVelocities = [];
      }
    }
    if (!contextLost && !disposed) renderer.render(scene, camera);
  }
  animate();

  const ready = Promise.all(assetPromises).then(() => {
    const propPositions = [[-3.6, -3.4], [3.5, 3.3], [-3.5, 3.4]];
    propPositions.forEach(([x, z]) => {
      const tree = (pawnTemplates.get("jungle_tree") ?? makeFallback("tree")).clone(true);
      tree.position.set(x, 0.12, z); tree.scale.setScalar(0.8); props.add(tree);
    });
    const pedestalModel = (pawnTemplates.get("pedestal") ?? makeFallback("pedestal")).clone(true);
    pedestalModel.position.set(CROWN_CAVE_LAYOUT.centerX, CROWN_CAVE_LAYOUT.pedestalY, CROWN_CAVE_LAYOUT.centerZ); pedestalModel.scale.setScalar(CROWN_CAVE_LAYOUT.pedestalScale); props.add(pedestalModel);
    const diceModel = (pawnTemplates.get("wooden_dice") ?? makeFallback("dice")).clone(true);
    diceModel.position.set(0.9, 0.22, 0); diceModel.scale.setScalar(0.55); props.add(diceModel);
    ["fox", "rat"].forEach((kind, index) => {
      const mascot = (pawnTemplates.get(kind) ?? makeFallback(kind)).clone(true);
      mascot.position.set(index ? 3.25 : -3.25, 0.18, index ? -2.7 : 2.7);
      mascot.scale.setScalar(0.32); decorativePawns.add(mascot);
    });
    return true;
  });

  return {
    ready,
    updateGame,
    pulseCamera(kind = "dice") { cameraPulseStrength = kind === "capture" ? 1.25 : kind === "power" ? 1.5 : kind === "six" ? 1.8 : 0.55; cameraPulseUntil = performance.now() + 520; },
    resetView() { resize(); cameraPulseUntil = 0; captureCinematic=null; scene.fog.density=.018; },
    setCaptureFastPlay,
    animatePawn,
    animateCapture,
    getFallbackAssets: () => [...fallbackKinds],
    selectPawn(tokenId) { selected = tokenId; },
    resetTransient() {
      animations.clear(); legalPawnIds.clear(); victoryActive = false; victoryStartedAt = 0; captureCinematic=null; camera.position.copy(cameraHome); camera.lookAt(cameraHomeTarget); scene.fog.density=.018;
      for (const timer of transientTimers) clearTimeout(timer);
      transientTimers.clear();
      for (const dust of transientDust) {
        scene.remove(dust); dust.geometry.dispose(); dust.material.dispose();
      }
      transientDust.clear();
      if (victoryParticles) {
        board.remove(victoryParticles); victoryParticles.geometry.dispose(); victoryParticles.material.dispose();
        victoryParticles = null; victoryParticlePositions = null; victoryParticleVelocities = [];
      }
      while (legalHighlights.children.length) {
        const marker = legalHighlights.children[0]; legalHighlights.remove(marker);
        marker.geometry?.dispose(); marker.material?.dispose();
      }
    },
    dispose() {
      if (disposed) return; disposed = true; cancelAnimationFrame(frame); resizeObserver?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointer);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost, false);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored, false);
      for (const timer of transientTimers) clearTimeout(timer); transientTimers.clear();
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) for (const material of (Array.isArray(object.material) ? object.material : [object.material])) material.dispose();
      });
      renderer.dispose(); renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    }
  };
}
