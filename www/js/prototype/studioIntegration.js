import {validateModelFile,createModelRecord,createSceneSettings,updateSceneSettings,resetSceneSettings,formatBytes,serializeStudioProject,parseStudioProject} from "./studioCore.js";
const STORAGE_KEY="titan-studio-project-v1";
export function initStudioWorkspace(main){
 if(!main||document.getElementById("titanStudioWorkspace"))return;
 const panel=document.createElement("section");panel.id="titanStudioWorkspace";panel.className="card titan-workspace-card hidden";
 panel.innerHTML='<div class="panel-header"><h2>3D Studio workspace</h2><span class="titan-demo-note">Local 3D preview</span></div><p>Load a GLB/GLTF model into the existing Three.js viewer. Model files remain local; no upload is performed.</p><label class="titan-studio-field">3D model file<input id="titanStudioModel" type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json"></label><p id="titanStudioModelStatus" class="titan-demo-note" aria-live="polite">No model selected.</p><div class="titan-studio-controls"><label>Quality<select id="titanStudioPreset"><option value="draft">Draft</option><option value="balanced" selected>Balanced</option><option value="detail">Detail</option></select></label><label>Scale <output id="titanStudioScaleValue">1.0×</output><input id="titanStudioScale" type="range" min="0.1" max="10" step="0.1" value="1"></label><label>Rotation <output id="titanStudioRotationValue">0°</output><input id="titanStudioRotation" type="range" min="0" max="360" step="5" value="0"></label><label>Background<select id="titanStudioBackground"><option value="dark">Dark</option><option value="light">Light</option><option value="neutral">Neutral</option></select></label></div><div class="titan-studio-actions"><button id="titanStudioReset" type="button" class="pill-btn">Reset settings</button><button id="titanStudioResetView" type="button" class="pill-btn">Reset camera</button><button id="titanStudioExport" type="button" class="pill-btn">Export project JSON</button><label class="pill-btn">Import project<input id="titanStudioImport" type="file" accept="application/json" hidden></label></div><p id="titanStudioStatus" class="titan-demo-note" aria-live="polite">Touch drag rotates the model; pinch or wheel zooms; two-finger drag pans. Settings save locally on this device.</p>';
 const nav=document.getElementById("titanWorkspaceNav");if(nav)nav.after(panel);else main.prepend(panel);
 let model=null,settings=resetSceneSettings(),modelObjectUrl=null;
 const el=id=>document.getElementById(id),say=t=>{el("titanStudioStatus").textContent=t;};
 function saveLocal(){try{localStorage.setItem(STORAGE_KEY,serializeStudioProject({model,settings}));}catch{say("Local save unavailable. Export the project JSON to keep a copy.");}}
 function applySettings(){const viewer=window.titanViewer;if(viewer?.applyStudioSettings){try{viewer.applyStudioSettings(settings);}catch(e){say("Viewer settings error: "+e.message);}}}
 function render(){el("titanStudioPreset").value=settings.preset;el("titanStudioScale").value=settings.scale;el("titanStudioScaleValue").textContent=settings.scale.toFixed(1)+"×";el("titanStudioRotation").value=settings.rotation;el("titanStudioRotationValue").textContent=settings.rotation+"°";el("titanStudioBackground").value=settings.background;applySettings();}
 function patch(key,value){try{settings=updateSceneSettings(settings,{[key]:value});render();saveLocal();say("Viewer updated and project saved locally.");}catch(e){say(e.message);}}
 el("titanStudioModel").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file){model=null;el("titanStudioModelStatus").textContent="No model selected.";saveLocal();return;}
  const result=validateModelFile(file);if(!result.ok){el("titanStudioModelStatus").textContent="Model rejected: "+result.issues.join(", ");return;}
  const viewer=window.titanViewer;if(!viewer?.loadModel){say("3D viewer is not ready. Reload the page and try again.");return;}
  const nextUrl=URL.createObjectURL(file);el("titanStudioModelStatus").textContent="Loading "+file.name+"…";
  try{
   await viewer.loadModel(nextUrl,{onProgress:p=>{if(Number.isFinite(p))el("titanStudioModelStatus").textContent="Loading "+file.name+" · "+Math.round(p*100)+"%";}});
   if(modelObjectUrl)URL.revokeObjectURL(modelObjectUrl);modelObjectUrl=nextUrl;
   model=createModelRecord(file);window.titanDownloadModel?.(nextUrl,file.name,true);render();saveLocal();
   el("titanStudioModelStatus").textContent=model.name+" · "+formatBytes(model.sizeBytes)+" · loaded in viewer";
   say("Model loaded in Three.js viewer. The original file remains local.");
  }catch(err){URL.revokeObjectURL(nextUrl);el("titanStudioModelStatus").textContent="Could not load model: "+err.message+" (GLTF files may need companion texture files; GLB is recommended).";say("Model load failed.");}
  e.target.value="";
 });
 el("titanStudioPreset").addEventListener("change",e=>patch("preset",e.target.value));
 el("titanStudioScale").addEventListener("input",e=>patch("scale",Number(e.target.value)));
 el("titanStudioRotation").addEventListener("input",e=>patch("rotation",Number(e.target.value)));
 el("titanStudioBackground").addEventListener("change",e=>patch("background",e.target.value));
 el("titanStudioReset").addEventListener("click",()=>{settings=resetSceneSettings();render();saveLocal();say("Scene settings reset.");});
 el("titanStudioResetView").addEventListener("click",()=>{window.titanViewer?.resetView?.();say("Camera reset.");});
 el("titanStudioExport").addEventListener("click",()=>{try{const content=serializeStudioProject({model,settings});const url=URL.createObjectURL(new Blob([content],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="titan-3d-studio-project.json";a.click();URL.revokeObjectURL(url);say("Studio project exported.");}catch(e){say(e.message);}});
 el("titanStudioImport").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=parseStudioProject(await file.text());model=data.model;settings=data.settings;render();saveLocal();el("titanStudioModelStatus").textContent=model?model.name+" · "+formatBytes(model.sizeBytes)+" · metadata restored; reselect file to load geometry":"No model selected.";say("Studio settings restored. Re-select the model file to load its geometry.");}catch(err){say("Import rejected: "+err.message);}e.target.value="";});
 try{const saved=localStorage.getItem(STORAGE_KEY);if(saved){const data=parseStudioProject(saved);model=data.model;settings=data.settings;if(model)el("titanStudioModelStatus").textContent=model.name+" · saved metadata restored; reselect file to load geometry";}}catch{localStorage.removeItem(STORAGE_KEY);}
 render();
 document.addEventListener("click",e=>{if(e.target.closest?.("#titanWorkspaceNav [data-route='studio']"))panel.classList.remove("hidden");});
 const observer=new MutationObserver(()=>{const studio=nav?.querySelector("[data-route='studio']");panel.classList.toggle("hidden",!studio?.classList.contains("active"));});observer.observe(main,{attributes:true,subtree:true,attributeFilter:["class"]});
 window.addEventListener("beforeunload",()=>{if(modelObjectUrl)URL.revokeObjectURL(modelObjectUrl);});
}
