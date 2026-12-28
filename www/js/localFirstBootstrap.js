import {localCacheStats} from "./localFirstStore.js";
import {storageAdapterRegistry} from "./storage/adapterRegistry.js";
import {createRuntimeStatusPoller,RUNTIME_POLL_POLICY} from "./runtimeStatusPoller.js";

export function registerLocalFirst(){
  // Android diagnostic build: disable registration and clear stale TITAN shell caches.
  if("serviceWorker" in navigator){navigator.serviceWorker.getRegistrations().then(items=>Promise.all(items.map(item=>item.unregister()))).catch(()=>{});}
  if("caches" in window){caches.keys().then(keys=>Promise.all(keys.filter(key=>/^(titan-|ai-3d-forge|ai-3d-forg)/i.test(key)).map(key=>caches.delete(key)))).catch(()=>{});}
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
