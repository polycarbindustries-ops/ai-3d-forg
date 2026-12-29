import { apiFetch } from "./apiClient.js";


import { initViewer } from "./viewer/scene.js";
import { createViewerFallback } from "./viewer/viewerFallback.js";
import { createProceduralGlb } from "./procedural/textTo3d.js";
import { createJunglePawnGlb } from "./procedural/jungleLudoPawns.js";
import { createImageReliefGlb } from "./procedural/imageReliefGlb.js";
import { validateVideoFrameDimensions, getVideoFrameSampleTimes } from "./procedural/videoFrameValidation.js";
import {putAsset,listAssets,getAsset,enqueue3DJob,listQueued3DJobs,updateQueued3DJob,removeQueued3DJob} from "./localFirstStore.js";
import {create3DResumeCoordinator,queueRetryDelayMs as scheduledRetryDelayMs,nextQueueRetryDelayMs} from "./offline3DResume.js";

// Live Render Backend
const API_BASE_URL = "https://ai-3d-forg.onrender.com";
window.TITAN_API_BASE_URL = API_BASE_URL;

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
const videoTo3DPanel = document.getElementById("videoTo3DPanel");

// Text-to-3D elements
const promptInput = document.getElementById("promptInput");
const charCount = document.getElementById("charCount");
const styleSelector = document.getElementById("styleSelector");
const qualitySelector = document.getElementById("qualitySelector");
const generateBtn = document.getElementById("generateBtn");
const genProgressWrap = document.getElementById("genProgressWrap");
const genProgressFill = document.getElementById("genProgressFill");
const genProgressText = document.getElementById("genProgressText");

// Image-to-3D elements (White Mesh)
const imageUpload = document.getElementById("imageUpload");
const imagePreviewWrap = document.getElementById("imagePreviewWrap");
const imagePreview = document.getElementById("imagePreview");
const imageFileName = document.getElementById("imageFileName");
const imageGenerateBtn = document.getElementById("imageGenerateBtn");
const imageProgressWrap = document.getElementById("imageProgressWrap");
const imageProgressFill = document.getElementById("imageProgressFill");
const imageProgressText = document.getElementById("imageProgressText");

// Image-to-3D elements (Textured Model)
const texturedGenerateBtn = document.getElementById("texturedGenerateBtn");
const imageLocalFallbackBtn = document.getElementById("imageLocalFallbackBtn");
const texturedProgressWrap = document.getElementById("texturedProgressWrap");
const texturedProgressFill = document.getElementById("texturedProgressFill");
const texturedProgressText = document.getElementById("texturedProgressText");

// State
let selectedStyle = "Realistic";
let selectedQuality = "Standard";

let currentModelUrl = null;
let currentModelName = "ai-3d-forge-model.glb";
let isObjectUrl = false;

let selectedImageFile = null;
let imagePreviewUrl = null;

let viewer=null;
let viewerInitialized=false;
function ensureViewer(){
 if(viewerInitialized)return viewer;
 viewerInitialized=true;
 try{
  viewer=initViewer(viewerContainer);
  viewer.available=true;
 }catch(error){
  viewer=createViewerFallback(error);
  viewerContainer?.classList.add("viewer-unavailable");
  const placeholder=viewerContainer?.querySelector(".viewer-placeholder");
  if(placeholder)placeholder.textContent=viewer.reason;
  if(statusEl)statusEl.textContent="3D PREVIEW UNAVAILABLE — CHAT AND OTHER WORKSPACES CAN STILL BE USED";
  console.warn("3D viewer initialization unavailable; continuing without WebGL:",error);
 }
 viewerContainer?.addEventListener("webglcontextlost",event=>{
  event.preventDefault();
  try{viewer?.dispose?.();}catch{}
  viewer=createViewerFallback(new Error("WebGL context was lost. Reload the app to restore 3D preview."));
  viewerContainer.classList.add("viewer-unavailable");
  const placeholder=viewerContainer.querySelector(".viewer-placeholder");
  if(placeholder)placeholder.textContent=viewer.reason;
  updateDownloadState(null,"",false);
  setStatus("3D PREVIEW PAUSED — LOW MEMORY OR GRAPHICS RESET. RELOAD TO RECOVER.",true);
 });
  setTimeout(restoreCachedModelPreview,0);
 return viewer;
}
window.__titanInitViewer=ensureViewer;
window.titanViewer=new Proxy({},{
 get(_target,property){
  if(property==="available")return Boolean(viewer?.available);
  if(property==="initialized")return viewerInitialized;
  return (...args)=>{
   const instance=ensureViewer();
   const member=instance?.[property];
   return typeof member==="function"?member.apply(instance,args):member;
  };
 }
});
function markViewerModelLoaded() {
  viewerContainer?.classList.add("has-model");
}

function updateGameAssetStats(stats, filename){
  const panel=document.getElementById("gameAssetStats");
  const content=document.getElementById("gameAssetStatsContent");
  if(!panel||!content||!stats)return;
  const rows=[
    ["File",filename||"Generated asset"],
    ["Format",stats.format||"GLB"],
    ["Binary validation",stats.validGlb===false?"Not verified":"Passed"],
    ["Meshes",String(stats.meshes??"—")],
    ["Triangles",Number.isFinite(stats.triangles)?stats.triangles.toLocaleString():"—"],
    ["File size",Number.isFinite(stats.bytes)?(stats.bytes/1024/1024).toFixed(2)+" MB":"—"],
    ["Pivot",stats.centered&&stats.baseAtZero?"Centered · Y=0":"Check required"],
    ["Texture",stats.textureIncluded?"Embedded":"None"],
    ["Engine",stats.engineBadge||(String(stats.method||"").includes("neural")?"AI Neural GPU Mesh":String(stats.method||"").includes("llm")?"LLM Blueprint + Local 3D Engine":"Local Offline Engine")],
    ["Method",stats.method||"Provider output"]
  ];
  content.replaceChildren(...rows.map(([label,value])=>{const item=document.createElement("p");const strong=document.createElement("strong");strong.textContent=label+": ";item.append(strong,document.createTextNode(value));return item;}));
  panel.classList.remove("hidden");
}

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
  if(objectUrl&&typeof url==="string"&&url.startsWith("blob:")){
    fetch(url).then(response=>{if(!response.ok)throw new Error("Local model blob unavailable");return response.blob();}).then(blob=>putAsset("model-"+Date.now()+"-"+blob.size,blob,{name:currentModelName})).catch(error=>console.warn("Local model cache skipped:",error.message));
  }

  if (downloadBtn) {
    downloadBtn.disabled = !currentModelUrl;
  }
}

window.titanDownloadModel = updateDownloadState;
async function restoreCachedModelPreview(){
  if(!viewer?.available||typeof viewer.loadModel!=="function")return;
  try{
    const assets=await listAssets();
    const latest=assets[0];
    if(!latest)return;
    const cached=await getAsset(latest.id);
    if(!cached?.blob)return;
    const url=URL.createObjectURL(cached.blob);
    await ensureViewer().loadModel(url);
    markViewerModelLoaded();
    updateDownloadState(url,cached.name,true);
    setStatus("RESTORED LOCAL 3D PREVIEW: "+cached.name);
  }catch(error){console.warn("Cached 3D preview restore skipped:",error.message);}
}


// Safe filename
function createSafeFilename(name, suffix = "") {
  const base =
    name
      .toLowerCase()
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "ai-3d-forge-model";

  return `${base}${suffix}.glb`;
}

// Enable / disable both Image-to-3D buttons
function setImageButtonsDisabled(disabled) {
  if (imageGenerateBtn) imageGenerateBtn.disabled = disabled;
  if (texturedGenerateBtn) texturedGenerateBtn.disabled = disabled;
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
  videoTo3DPanel?.classList.add("hidden");

  setStatus("TEXT-TO-3D STUDIO READY");
});

btnImageTo3D?.addEventListener("click", () => {
  setActiveMode(btnImageTo3D);

  textTo3DPanel?.classList.add("hidden");
  imageTo3DPanel?.classList.remove("hidden");
  videoTo3DPanel?.classList.add("hidden");

  setStatus("IMAGE-TO-3D STUDIO READY");
});

btnVideoTo3D?.addEventListener("click", () => {
  setActiveMode(btnVideoTo3D);

  textTo3DPanel?.classList.add("hidden");
  imageTo3DPanel?.classList.add("hidden");
  videoTo3DPanel?.classList.remove("hidden");

  setStatus("VIDEO FRAME BRIDGE READY — LOCAL EXTRACTION");
});

// Text prompt character count
promptInput?.addEventListener("input", () => {
  if (charCount) {
    charCount.textContent = `${promptInput.value.length} / 300`;
  }
});


document.querySelectorAll("[data-jungle-pawn]").forEach(button=>{
  button.addEventListener("click",async()=>{
    const kind=button.dataset.junglePawn;
    const old=button.textContent;button.disabled=true;button.textContent="Building…";
    try{
      setStatus("BUILDING "+kind.toUpperCase()+" GAME PAWN LOCALLY — NO API CALL");
      const pawn=await createJunglePawnGlb(kind,selectedQuality);
      await ensureViewer().loadModel(pawn.url);markViewerModelLoaded();
      updateDownloadState(pawn.url,pawn.filename,true);
      updateGameAssetStats(pawn.stats,pawn.filename);
      setStatus(kind.toUpperCase()+" PAWN READY · "+pawn.stats.meshes+" MESHES · "+pawn.stats.triangles+" TRIANGLES · Y=0 · VALID GLB 2.0");
    }catch(error){setStatus("PAWN GENERATION FAILED: "+error.message,true);}
    finally{button.disabled=false;button.textContent=old;}
  });
});

// Quick prompts
document.querySelectorAll(".quick-prompts [data-prompt]").forEach((pill) => {
  pill.addEventListener("click", () => {
    if (!promptInput) return;

    promptInput.value = pill.dataset.prompt || "";

    if (charCount) {
      charCount.textContent = `${promptInput.value.length} / 300`;
    }

    setStatus("PROMPT ADDED — TAP GENERATE 3D MODEL WHEN READY");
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
    const response = await apiFetch(`${API_BASE_URL}/health`);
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
    return;
  }

  generateBtn.disabled = true;

  genProgressWrap?.classList.remove("hidden");
  genProgressWrap?.classList.remove("is-error");

  if (genProgressFill) genProgressFill.style.width = "15%";

  if (genProgressText) {
    genProgressText.textContent = "Connecting to backend...";
  }

  setStatus("SENDING TEXT PROMPT...");

  try {
    const response = await apiFetch(`${API_BASE_URL}/api/generate`, {
      method: "POST",
      timeoutMs: 300_000,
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

    if (response.status === 501) {
      if (genProgressFill) genProgressFill.style.width = "65%";
      if (genProgressText) genProgressText.textContent = "Building a local procedural 3D model (no AI/API call)...";
      const localModel = await createProceduralGlb(prompt, selectedStyle, selectedQuality);
      await ensureViewer().loadModel(localModel.url);
      markViewerModelLoaded();
      updateDownloadState(localModel.url, localModel.filename, true);
      if (genProgressFill) genProgressFill.style.width = "100%";
      if (genProgressText) genProgressText.textContent = "Offline procedural model ready · " + localModel.shape;
      setStatus("OFFLINE PROCEDURAL MODEL READY — THIS IS TEMPLATE GEOMETRY, NOT AI-GENERATED");
      return;
    }

    if (!response.ok) {
      const serverError = new Error(
        data.error ||
        data.message ||
        `Server error (${response.status})`
      );
      serverError.code = data.code || "";
      throw serverError;
    }

    const modelUrl = data.modelUrl || data.url || data.glbUrl;

    if (modelUrl) {
      if (genProgressFill) genProgressFill.style.width = "75%";

      if (genProgressText) {
        genProgressText.textContent = "Loading 3D model...";
      }

      await ensureViewer().loadModel(modelUrl);
      markViewerModelLoaded();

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

    const needsOwnerSetup =
      error?.code === "ACCESS_CODE_NOT_CONFIGURED" ||
      /owner access code is not configured/i.test(error?.message || "");
    const ownerAuthFailure = needsOwnerSetup || /access code is missing or incorrect|access_code_(?:missing|invalid|not_configured)/i.test(String(error?.message||"")+" "+String(error?.code||""));
    const localTextFallbackAllowed = !ownerAuthFailure && /HF_FREE_QUOTA_LOCKED|quota|ZeroGPU|rate.?limit|too many requests|429|HTTP 5\\d\\d|HTTP 400|temporarily unavailable|timed? ?out|provider.*(unavailable|malformed|invalid)|generation.*locked|malformed|invalid (?:json|blueprint|response)|incomplete (?:blueprint|response)|schema validation|failed to parse|networkerror|failed to fetch/i.test(String(error?.message||"")+" "+String(error?.code||""));
    if(localTextFallbackAllowed){
      try{
        if(genProgressText)genProgressText.textContent="Cloud generation unavailable; building local procedural template (no API call)…";
        const localModel=await createProceduralGlb(prompt,selectedStyle,selectedQuality);
        await ensureViewer().loadModel(localModel.url);markViewerModelLoaded();
        updateDownloadState(localModel.url,localModel.filename,true);
        if(genProgressFill)genProgressFill.style.width="100%";
        if(genProgressText)genProgressText.textContent="Offline procedural template ready · "+localModel.shape;
        setStatus("OFFLINE PROCEDURAL MODEL READY — TEMPLATE GEOMETRY, NOT AI-GENERATED");
        return;
      }catch(localError){console.warn("Offline text fallback failed:",localError);}
    }
    const displayError = needsOwnerSetup
      ? "Owner access is not configured. Set TITAN_ACCESS_CODE in Render Environment (minimum 16 characters), save and redeploy, then open AI Chat → Private owner access code and save the same code on this device. Never put this secret in frontend source or GitHub."
      : /access code is missing or incorrect/i.test(error?.message || "")
        ? "Access code is missing or incorrect. Open AI Chat → Private owner access code and save the same TITAN_ACCESS_CODE configured in Render, then retry. Access remains locked until valid."
        : error.message || "An unexpected generation error occurred.";

    genProgressWrap?.classList.add("is-error");
    if (genProgressFill) genProgressFill.style.width = "100%";
    if (genProgressText) genProgressText.textContent = displayError;

    setStatus(`TEXT-TO-3D ERROR: ${displayError}`, true);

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

  setImageButtonsDisabled(true);
  if(imageLocalFallbackBtn)imageLocalFallbackBtn.disabled=true;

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

  setImageButtonsDisabled(false);
  if(imageLocalFallbackBtn)imageLocalFallbackBtn.disabled=false;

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


let active3DQueueId=null,queueResumeRunning=false,queueRetryTimer=null;
async function resumeQueued3DJobs(source="resume"){
  if(queueResumeRunning)return;
  queueResumeRunning=true;
  try{
    const jobs=await listQueued3DJobs();
    for(const job of jobs){
      if(job.id===active3DQueueId||job.nextAttemptAt>Date.now()||!job.file)continue;
      try{
        setStatus("RESUMING OFFLINE 3D JOB: "+(job.name||job.id));
        const model=await createImageReliefGlb(job.file);
        await ensureViewer().loadModel(model.url);markViewerModelLoaded();
        updateDownloadState(model.url,model.filename,true);
        updateGameAssetStats(model.stats,model.filename);
        await removeQueued3DJob(job.id);
        setStatus("OFFLINE 3D JOB RESTORED · "+model.filename+" · VALID GLB 2.0");
      }catch(error){
        const attempts=Math.min(10,(Number(job.attempts)||0)+1);
        await updateQueued3DJob(job.id,{attempts,nextAttemptAt:Date.now()+scheduledRetryDelayMs(attempts,{jitter:0.15})});
        console.warn("Queued local 3D job will retry:",error.message);
      }
    }
    const pending=await listQueued3DJobs();
    const retryDelay=nextQueueRetryDelayMs(pending,Date.now());
    if(queueRetryTimer!==null){window.clearTimeout(queueRetryTimer);queueRetryTimer=null;}
    if(retryDelay!==null){
      queueRetryTimer=window.setTimeout(()=>{
        queueRetryTimer=null;
        void queueResumeCoordinator.trigger("backoff-retry");
      },Math.max(1000,retryDelay));
    }
  }catch(error){console.warn("Offline 3D queue scan skipped:",error.message);}
  finally{queueResumeRunning=false;}
}
const queueResumeCoordinator=create3DResumeCoordinator({windowTarget:window,documentTarget:document,capacitorApp:window.Capacitor?.Plugins?.App,onResume:resumeQueued3DJobs,startupDelayMs:1200});


async function runLocalImageRelief(file=selectedImageFile,progressText=imageProgressText,progressFill=imageProgressFill){
  if(!file)throw new Error("Select an image first.");
  if(progressText)progressText.textContent="Building local textured 2.5D relief (no cloud/API call)…";
  if(progressFill)progressFill.style.width="65%";
  const model=await createImageReliefGlb(file);
  await ensureViewer().loadModel(model.url);markViewerModelLoaded();
  updateDownloadState(model.url,model.filename,true);
  updateGameAssetStats(model.stats,model.filename);
  if(progressFill)progressFill.style.width="100%";
  if(progressText)progressText.textContent="Offline relief ready · "+model.stats.meshes+" meshes · "+model.stats.triangles+" triangles · texture embedded";
  setStatus("OFFLINE IMAGE RELIEF READY — TEXTURED 2.5D STANDEE, NOT FULL AI 3D RECONSTRUCTION");
  return model;
}

// Reusable Image-to-3D runner
async function runImageTo3D({
  endpoint,
  label,
  suffix,
  progressWrap,
  progressFill,
  progressText
}) {
  const imageFile = selectedImageFile;

  if (!imageFile) {
    setStatus("Please select an image first.", true);
    return;
  }

  setImageButtonsDisabled(true);
  let queuedJobId=null;
  try{const queued=await enqueue3DJob(imageFile,{kind:"image-relief",name:imageFile.name});queuedJobId=queued.id;active3DQueueId=queued.id;}catch(queueError){console.warn("Persistent 3D queue unavailable; current request will continue:",queueError.message);}

  progressWrap?.classList.remove("hidden");

  if (progressFill) {
    progressFill.style.width = "10%";
  }

  if (progressText) {
    progressText.textContent = "Preparing your image...";
  }

  setStatus(`CONNECTING TO HUGGING FACE (${label})...`);

  try {
    const imageData = await imageToDataURL(imageFile);

    if (progressFill) {
      progressFill.style.width = "25%";
    }

    if (progressText) {
      progressText.textContent =
        label === "TEXTURED"
          ? "Generating textured 3D model (may take 1-2 min)..."
          : "Sending image to AI server...";
    }

    const response = await apiFetch(`${API_BASE_URL}${endpoint}`, {
      method: "POST",
      timeoutMs: 300_000,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        image: imageData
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

    if (!modelUrl) {
      throw new Error("AI server did not return a 3D model URL.");
    }

    if (progressFill) {
      progressFill.style.width = "80%";
    }

    if (progressText) {
      progressText.textContent = "Loading generated 3D model...";
    }

    await ensureViewer().loadModel(modelUrl);
      markViewerModelLoaded();

    updateDownloadState(
      modelUrl,
      createSafeFilename(imageFile.name, suffix),
      false
    );

    if (progressFill) {
      progressFill.style.width = "100%";
    }

    if (progressText) {
      progressText.textContent =
        label === "TEXTURED"
          ? "Textured 3D model generation complete!"
          : "Image-to-3D generation complete!";
    }

    if(queuedJobId)await removeQueued3DJob(queuedJobId).catch(()=>{});

    setStatus(
      label === "TEXTURED"
        ? "TEXTURED 3D MODEL GENERATED SUCCESSFULLY"
        : "IMAGE-TO-3D MODEL GENERATED SUCCESSFULLY"
    );

  } catch (error) {
    console.error(`${label} Image-to-3D error:`, error);
    const message = String(error?.message || "An unexpected generation error occurred.");
    const needsOwnerAccess = /access code is missing or incorrect|owner access code is not configured|access_code_(?:missing|invalid|not_configured)/i.test(message + " " + String(error?.code || ""));
    const quotaOrProviderBlocked = !navigator.onLine || /failed to fetch|networkerror|load failed|invalid.*(?:glb|gltf)|(?:glb|gltf).*(?:invalid|corrupt|truncated)|model.*(?:parse|decode|load).*failed|HF_FREE_QUOTA_LOCKED|quota|ZeroGPU|temporarily unavailable|timed? ?out|HTTP 503|HTTP 429|provider.*unavailable|generation.*locked/i.test(message+" "+String(error?.code||""));
    if(quotaOrProviderBlocked&&!needsOwnerAccess){
      try{
        await runLocalImageRelief(imageFile,progressText,progressFill);
        if(queuedJobId)await removeQueued3DJob(queuedJobId).catch(()=>{});
        progressWrap?.classList.remove("is-error");
        return;
      }catch(localError){
        console.warn("Offline image relief fallback failed:",localError);
      }
    }
    if(needsOwnerAccess&&queuedJobId)await removeQueued3DJob(queuedJobId).catch(()=>{});
    if(queuedJobId&&!needsOwnerAccess)await updateQueued3DJob(queuedJobId,{attempts:1,nextAttemptAt:Date.now()+queueRetryDelayMs(1)}).catch(()=>{});
    const displayError = needsOwnerAccess
      ? "Access code is missing or incorrect. Open AI Chat → Private owner access code and save the same TITAN_ACCESS_CODE configured in Render. If the server code is not configured, set it in Render Environment and redeploy. Access remains locked until valid."
      : message;
    progressWrap?.classList.add("hidden");
    progressWrap?.classList.remove("is-error");
    if (progressFill) progressFill.style.width = "0%";
    if (progressText) progressText.textContent = "Generation stopped.";
    setStatus(`IMAGE-TO-3D ERROR: ${displayError}`, true);
  } finally {
    active3DQueueId=null;
    setImageButtonsDisabled(!selectedImageFile);
  }
}


imageLocalFallbackBtn?.addEventListener("click",async()=>{
  if(!selectedImageFile)return;
  imageLocalFallbackBtn.disabled=true;
  setImageButtonsDisabled(true);
  imageProgressWrap?.classList.remove("hidden");
  try{await runLocalImageRelief(selectedImageFile,imageProgressText,imageProgressFill);}
  catch(error){setStatus("OFFLINE IMAGE FALLBACK ERROR: "+error.message,true);if(imageProgressText)imageProgressText.textContent="Fallback failed: "+error.message;}
  finally{imageLocalFallbackBtn.disabled=false;setImageButtonsDisabled(!selectedImageFile);}
});

const videoUpload=document.getElementById("videoUpload");
const videoGenerateBtn=document.getElementById("videoGenerateBtn");
const videoFileStatus=document.getElementById("videoFileStatus");
const videoProgressWrap=document.getElementById("videoProgressWrap");
const videoProgressFill=document.getElementById("videoProgressFill");
const videoProgressText=document.getElementById("videoProgressText");
let selectedVideoFile=null;
videoUpload?.addEventListener("change",()=>{
  selectedVideoFile=videoUpload.files?.[0]||null;
  const valid=selectedVideoFile&&selectedVideoFile.size>0&&selectedVideoFile.size<=80*1024*1024;
  videoGenerateBtn.disabled=!valid;
  videoFileStatus.textContent=!selectedVideoFile?"No video selected.":valid?selectedVideoFile.name+" · "+(selectedVideoFile.size/1048576).toFixed(1)+" MB":"Video must be smaller than 80 MB.";
});
function waitForMedia(target,event,timeout=15000){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{cleanup();reject(new Error("Video processing timed out."));},timeout);
    const cleanup=()=>{clearTimeout(timer);target.removeEventListener("loadedmetadata",loaded);target.removeEventListener("seeked",loaded);target.removeEventListener("error",failed);};
    const loaded=()=>{cleanup();resolve();};const failed=()=>{cleanup();reject(new Error("Video could not be decoded on this device."));};
    target.addEventListener(event,loaded,{once:true});target.addEventListener("error",failed,{once:true});
  });
}
async function extractBestVideoFrame(file){
  const source=URL.createObjectURL(file),video=document.createElement("video");
  video.muted=true;video.playsInline=true;video.preload="metadata";video.src=source;
  try{
    await waitForMedia(video,"loadedmetadata");
    if(!Number.isFinite(video.duration)||video.duration<=0)throw new Error("Video duration is unavailable.");
    const dimensions=validateVideoFrameDimensions(video.videoWidth,video.videoHeight);
    const {width,height}=dimensions;
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("Frame canvas is unavailable.");
    const samples=getVideoFrameSampleTimes(video.duration);
    let best=null,lastSampleError=null;
    for(let i=0;i<samples.length;i++){
      try{
        const seeked=waitForMedia(video,"seeked");video.currentTime=samples[i];await seeked;
        ctx.drawImage(video,0,0,width,height);
        const pixels=ctx.getImageData(0,0,width,height).data;let sum=0,sum2=0,count=0;
        for(let p=0;p<pixels.length;p+=16){const l=.2126*pixels[p]+.7152*pixels[p+1]+.0722*pixels[p+2];sum+=l;sum2+=l*l;count++;}
        const variance=sum2/count-(sum/count)**2;
        if(!best||variance>best.score)best={score:variance,time:samples[i],data:await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Frame extraction failed.")),"image/jpeg",.9))};
      }catch(error){lastSampleError=error;}
      videoProgressFill.style.width=((i+1)/samples.length*35).toFixed(0)+"%";
      videoProgressText.textContent="Extracting frame "+(i+1)+" of "+samples.length+"…";
    }
    if(!best)throw lastSampleError||new Error("No decodable video frame was found.");
    return new File([best.data],file.name.replace(/\.[^.]+$/,"")+"-best-frame.jpg",{type:"image/jpeg"});
  }finally{URL.revokeObjectURL(source);video.removeAttribute("src");video.load();}
}
videoGenerateBtn?.addEventListener("click",async()=>{
  if(!selectedVideoFile)return;
  videoGenerateBtn.disabled=true;currentModelUrl=null;videoProgressWrap.classList.remove("hidden");
  videoProgressFill.style.width="5%";videoProgressText.textContent="Uploading video locally for frame extraction…";
  let videoFrame=null;
  try{
    const frame=await extractBestVideoFrame(selectedVideoFile);
    videoFrame=frame;
    selectedImageFile=frame;
    videoProgressText.textContent="Best frame selected. Starting Image-to-3D generation…";
    videoProgressFill.style.width="40%";
    await runImageTo3D({endpoint:"/api/image-to-3d-textured",label:"VIDEO FRAME TEXTURED",suffix:"-video-frame",progressWrap:videoProgressWrap,progressFill:videoProgressFill,progressText:videoProgressText});
    if(currentModelUrl)videoProgressText.textContent="Ready to download · generated from one extracted frame. Multi-view reconstruction is not claimed.";
  }catch(error){
    console.warn("Video-to-3D bridge failed; checking local PBR-safe relief fallback:",error);
    if(videoFrame){
      try{
        videoProgressText.textContent="Cloud bridge unavailable; building local PBR-safe 2.5D relief…";
        await runLocalImageRelief(videoFrame,videoProgressText,videoProgressFill);
        videoProgressWrap.classList.remove("is-error");
        videoProgressText.textContent="Local PBR-safe 2.5D relief ready from one video frame; not multi-view 3D.";
      }catch(fallbackError){
        videoProgressText.textContent="Bridge and local fallback failed: "+fallbackError.message;
        videoProgressWrap.classList.add("is-error");
        setStatus("VIDEO FALLBACK ERROR: "+fallbackError.message,true);
      }
    }else{
      videoProgressText.textContent="No valid frame could be extracted: "+error.message;
      videoProgressWrap.classList.add("is-error");
      setStatus("VIDEO FRAME PIPELINE ERROR: "+error.message,true);
    }
  }finally{videoGenerateBtn.disabled=!selectedVideoFile;}
});

// Existing White-Mesh Shape Generation
imageGenerateBtn?.addEventListener("click", () => {
  runImageTo3D({
    endpoint: "/api/image-to-3d",
    label: "SHAPE",
    suffix: "",
    progressWrap: imageProgressWrap,
    progressFill: imageProgressFill,
    progressText: imageProgressText
  });
});

// Textured 3D Generation
texturedGenerateBtn?.addEventListener("click", () => {
  runImageTo3D({
    endpoint: "/api/image-to-3d-textured",
    label: "TEXTURED",
    suffix: "-textured",
    progressWrap: texturedProgressWrap,
    progressFill: texturedProgressFill,
    progressText: texturedProgressText
  });
});

// EXISTING GLB / GLTF UPLOAD
glbUpload?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  const objectUrl = URL.createObjectURL(file);

  setStatus(`LOADING MODEL: ${file.name}`);

  try {
    await ensureViewer().loadModel(objectUrl, {
      onProgress: (progress) => {
        if (Number.isFinite(progress)) setStatus(`LOADING MODEL: ${Math.round(progress * 100)}%`);
      }
    });
    markViewerModelLoaded();

    updateDownloadState(objectUrl, file.name, true);
    setStatus(`MODEL LOADED: ${file.name} · saving local preview cache...`);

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

// AI AGENT -> EXISTING 3D VIEWER BRIDGE
window.addEventListener("ai3d:agent-model-ready", async (event) => {
  const { modelUrl, filename, textured } = event.detail || {};

  if (!modelUrl) {
    setStatus("AI AGENT ERROR: Model URL missing.", true);
    return;
  }

  try {
    setStatus("AI AGENT: Loading generated 3D model...");

    await ensureViewer().loadModel(modelUrl);
      markViewerModelLoaded();

    updateDownloadState(
      modelUrl,
      filename || "ai-agent-model.glb",
      false
    );

    setStatus(
      textured
        ? "AI AGENT: TEXTURED 3D MODEL LOADED"
        : "AI AGENT: 3D MODEL LOADED"
    );

  } catch (error) {
    console.error("AI Agent Viewer error:", error);
    setStatus(`AI AGENT VIEWER ERROR: ${error.message}`, true);
  }
});

// Cleanup temporary URLs
window.addEventListener("beforeunload", () => {
  if (imagePreviewUrl) {
    URL.revokeObjectURL(imagePreviewUrl);
  }

  if (isObjectUrl && currentModelUrl) {
    URL.revokeObjectURL(currentModelUrl);
  }
});
