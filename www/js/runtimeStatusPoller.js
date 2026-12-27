import {apiFetch} from "./apiClient.js";

const MIN_POLL_MS=30_000,MAX_POLL_MS=120_000;
export function createRuntimeStatusPoller(baseUrl,{fetcher=apiFetch,onUpdate=()=>{},isVisible=()=>document.visibilityState!=="hidden"}={}){
  let timer=null,stopped=true,delay=MIN_POLL_MS,active=false;
  async function poll(){
    if(stopped||active||!isVisible())return schedule();
    active=true;
    const paths=["/health","/api/config","/api/providers"];
    const results=await Promise.all(paths.map(async path=>{
      try{const response=await fetcher(baseUrl+path,{timeoutMs:10_000,retries:1});const body=await response.json().catch(()=>({}));return {path,status:response.status,ok:response.ok,body};}
      catch(error){return {path,status:0,ok:false,error:error.message};}
    }));
    const healthy=results.every(item=>item.ok)&&results.find(item=>item.path==="/health")?.body?.success===true;
    const config=results.find(item=>item.path==="/api/config")?.body?.configuration;
    const snapshot={checkedAt:new Date().toISOString(),healthy,ownerCodeConfigured:config?.ownerAccess?.configured===true,results};
    onUpdate(snapshot);
    window.dispatchEvent(new CustomEvent("titan:runtime-status",{detail:snapshot}));
    delay=healthy?MIN_POLL_MS:Math.min(MAX_POLL_MS,delay*2);
    active=false;
    schedule();
  }
  function schedule(){if(stopped||timer!==null)return;timer=setTimeout(()=>{timer=null;void poll();},delay);}
  function refresh(){if(stopped)return;clearTimeout(timer);timer=null;delay=MIN_POLL_MS;void poll();}
  function start(){if(!stopped)return;stopped=false;void poll();}
  function stop(){stopped=true;clearTimeout(timer);timer=null;}
  const onVisible=()=>{if(isVisible())refresh();};
  const onOnline=()=>refresh();
  document.addEventListener("visibilitychange",onVisible);
  window.addEventListener("online",onOnline);
  return {start,stop,refresh,get delayMs(){return delay;},dispose(){stop();document.removeEventListener("visibilitychange",onVisible);window.removeEventListener("online",onOnline);}};
}
export const RUNTIME_POLL_POLICY=Object.freeze({minMs:MIN_POLL_MS,maxMs:MAX_POLL_MS,paths:["/health","/api/config","/api/providers"],ownerAuthProbe:"not-polled-to-avoid-failed-auth-attempts"});
