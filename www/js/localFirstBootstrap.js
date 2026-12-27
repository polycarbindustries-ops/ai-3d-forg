import {localCacheStats} from "./localFirstStore.js";
import {storageAdapterRegistry} from "./storage/adapterRegistry.js";
import {createRuntimeStatusPoller,RUNTIME_POLL_POLICY} from "./runtimeStatusPoller.js";

export function registerLocalFirst(){
  if("serviceWorker" in navigator){
    const swUrl=new URL("service-worker.js",document.baseURI);
    navigator.serviceWorker.register(swUrl.href,{scope:new URL("./",document.baseURI).pathname}).catch(error=>console.warn("Local shell cache unavailable:",error.message));
  }
  window.addEventListener("online",()=>window.dispatchEvent(new CustomEvent("titan:network-online")));
  window.addEventListener("offline",()=>window.dispatchEvent(new CustomEvent("titan:network-offline")));
  localCacheStats().then(stats=>window.dispatchEvent(new CustomEvent("titan:local-cache-ready",{detail:stats}))).catch(()=>{});
  storageAdapterRegistry.snapshot().then(snapshot=>window.dispatchEvent(new CustomEvent("titan:storage-pool-status",{detail:snapshot}))).catch(()=>{});
  const startPolling=()=>{
    if(window.titanRuntimeStatusPoller)return;
    const baseUrl=window.TITAN_API_BASE_URL||"https://ai-3d-forg.onrender.com";
    const poller=createRuntimeStatusPoller(baseUrl,{
      onUpdate:snapshot=>window.dispatchEvent(new CustomEvent("titan:runtime-status",{detail:snapshot}))
    });
    window.titanRuntimeStatusPoller=poller;
    poller.start();
  };
  setTimeout(startPolling,1000);
}
registerLocalFirst();
export {RUNTIME_POLL_POLICY};
