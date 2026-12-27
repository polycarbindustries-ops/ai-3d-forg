import {localCacheStats} from "./localFirstStore.js";
export function registerLocalFirst(){
  if("serviceWorker" in navigator){
    const swUrl=new URL("service-worker.js",document.baseURI);
    navigator.serviceWorker.register(swUrl.href,{scope:new URL("./",document.baseURI).pathname}).catch(error=>console.warn("Local shell cache unavailable:",error.message));
  }
  window.addEventListener("online",()=>window.dispatchEvent(new CustomEvent("titan:network-online")));
  window.addEventListener("offline",()=>window.dispatchEvent(new CustomEvent("titan:network-offline")));
  localCacheStats().then(stats=>window.dispatchEvent(new CustomEvent("titan:local-cache-ready",{detail:stats}))).catch(()=>{});
}
registerLocalFirst();
