const MAX_PROVIDERS=50;
function safeId(value){
 if(typeof value!=="string"||! /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value))throw new TypeError("Provider ID must be a safe identifier.");
 return value;
}
function bounded(value,label,min,max){
 if(!Number.isSafeInteger(value)||value<min||value>max)throw new RangeError(label+" is outside allowed bounds.");
 return value;
}
export function createProviderHealthMonitor({providers=[],probes={},clock=()=>Date.now(),timeoutMs=3000,concurrency=4,staleAfterMs=60000}={}){
 if(!Array.isArray(providers)||providers.length>MAX_PROVIDERS)throw new TypeError("providers must be a bounded array.");
 timeoutMs=bounded(timeoutMs,"timeoutMs",100,15000);
 concurrency=bounded(concurrency,"concurrency",1,8);
 staleAfterMs=bounded(staleAfterMs,"staleAfterMs",1000,3600000);
 const configured=providers.map(p=>({id:safeId(p.id),enabled:p.enabled!==false}));
 if(new Set(configured.map(p=>p.id)).size!==configured.length)throw new TypeError("Provider IDs must be unique.");
 const state=new Map(configured.map(p=>[p.id,{status:"unknown",checkedAt:0,latencyMs:null,reason:"not_checked"}]));
 async function checkOne(provider){
  const probe=probes[provider.id];
  if(typeof probe!=="function")return {...state.get(provider.id),providerId:provider.id,status:"unknown",reason:"no_probe_adapter"};
  const started=clock(),controller=new AbortController();let timer;
  try{
   const result=await Promise.race([
    Promise.resolve().then(()=>probe({signal:controller.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort(new Error("Provider health probe timed out."));reject(new Error("Provider health probe timed out."));},timeoutMs);})
   ]);
   const healthy=result===true||result?.healthy===true;
   const record={providerId:provider.id,status:healthy?"healthy":"degraded",checkedAt:clock(),latencyMs:Math.max(0,clock()-started),reason:healthy?"ok":String(result?.reason||"probe_unhealthy").slice(0,120)};
   state.set(provider.id,record);return {...record};
  }catch(error){
   const record={providerId:provider.id,status:"unavailable",checkedAt:clock(),latencyMs:Math.max(0,clock()-started),reason:String(error?.message||error).slice(0,120)};
   state.set(provider.id,record);return {...record};
  }finally{clearTimeout(timer);}
 }
 async function runChecks({providerIds}={}){
  const selected=providerIds===undefined?configured:providerIds.map(id=>{const p=configured.find(x=>x.id===safeId(id));if(!p)throw new TypeError("Unknown provider.");return p;});
  const results=new Array(selected.length);let cursor=0;
  async function worker(){while(true){const index=cursor++;if(index>=selected.length)return;results[index]=await checkOne(selected[index]);}}
  await Promise.all(Array.from({length:Math.min(concurrency,selected.length)},()=>worker()));
  return results;
 }
 function getStatus(){
  const now=clock();
  return configured.map(provider=>{
   const current=state.get(provider.id),stale=!current.checkedAt||now-current.checkedAt>staleAfterMs;
   return {providerId:provider.id,enabled:provider.enabled,status:stale?"stale":current.status,checkedAt:current.checkedAt,latencyMs:current.latencyMs,reason:stale?"health_data_stale":current.reason};
  });
 }
 return Object.freeze({runChecks,getStatus});
}
