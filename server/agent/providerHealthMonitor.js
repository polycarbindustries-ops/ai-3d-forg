const MAX_PROVIDERS=50;
const HEALTH_STATUSES=new Set(["unknown","healthy","degraded","unavailable"]);
function safeId(value){
 if(typeof value!=="string"||! /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value))throw new TypeError("Provider ID must be a safe identifier.");
 return value;
}
function bounded(value,label,min,max){
 if(!Number.isSafeInteger(value)||value<min||value>max)throw new RangeError(label+" is outside allowed bounds.");
 return value;
}
function normalizeStoredRecord(record,allowedIds){
 const providerId=safeId(record?.providerId);
 if(!allowedIds.has(providerId)||!HEALTH_STATUSES.has(record?.status))return null;
 const checkedAt=Number(record.checkedAt);
 if(!Number.isSafeInteger(checkedAt)||checkedAt<0)return null;
 const latencyMs=record.latencyMs===null?null:Number(record.latencyMs);
 if(latencyMs!==null&&(!Number.isSafeInteger(latencyMs)||latencyMs<0||latencyMs>3600000))return null;
 return {providerId,status:record.status,checkedAt,latencyMs,reason:String(record.reason||"restored").slice(0,120)};
}
export function createProviderHealthMonitor({providers=[],probes={},clock=()=>Date.now(),timeoutMs=3000,concurrency=4,staleAfterMs=60000,store}={}){
 if(!Array.isArray(providers)||providers.length>MAX_PROVIDERS)throw new TypeError("providers must be a bounded array.");
 timeoutMs=bounded(timeoutMs,"timeoutMs",100,15000);
 concurrency=bounded(concurrency,"concurrency",1,8);
 staleAfterMs=bounded(staleAfterMs,"staleAfterMs",1000,3600000);
 if(store!==undefined&&(!store||typeof store.loadAll!=="function"||typeof store.save!=="function"))throw new TypeError("Health store must implement loadAll and save.");
 const configured=providers.map(p=>({id:safeId(p.id),enabled:p.enabled!==false}));
 if(new Set(configured.map(p=>p.id)).size!==configured.length)throw new TypeError("Provider IDs must be unique.");
 const state=new Map(configured.map(p=>[p.id,{providerId:p.id,status:"unknown",checkedAt:0,latencyMs:null,reason:"not_checked"}]));
 const checkVersions=new Map(configured.map(p=>[p.id,0]));
 let initialized=false,initializationPromise=null;
 async function persist(record,version){
  if(!store)return record;
  try{
   const saved=await store.save({...record});
   if(checkVersions.get(record.providerId)!==version)return state.get(record.providerId);
   if(saved&&typeof saved==="object"){
    const persisted=normalizeStoredRecord(saved,new Set(configured.map(provider=>provider.id)));
    if(!persisted||persisted.providerId!==record.providerId)throw new Error("Persisted provider health result is invalid.");
    state.set(record.providerId,persisted);
    return persisted;
   }
   return record;
  }catch{
   if(checkVersions.get(record.providerId)!==version)return state.get(record.providerId);
   const failed={...record,status:"unavailable",reason:"health_persistence_failed"};
   state.set(record.providerId,failed);return failed;
  }
 }
 async function commitCheck(record,version){
  if(checkVersions.get(record.providerId)!==version)return state.get(record.providerId);
  state.set(record.providerId,record);
  return await persist(record,version);
 }
 async function initialize(){
  if(!store)return getStatus();
  if(initialized)return getStatus();
  if(initializationPromise)return initializationPromise;
  initializationPromise=(async()=>{
   const records=await store.loadAll();
   if(!Array.isArray(records)||records.length>MAX_PROVIDERS)throw new Error("Persisted provider health snapshot is invalid.");
   const allowedIds=new Set(configured.map(p=>p.id));
   for(const item of records){const record=normalizeStoredRecord(item,allowedIds);if(record)state.set(record.providerId,record);}
   initialized=true;
   return getStatus();
  })();
  try{return await initializationPromise;}
  finally{if(!initialized)initializationPromise=null;}
 }
 async function checkOne(provider){
  if(!provider.enabled)return {...state.get(provider.id),providerId:provider.id,status:"unknown",reason:"provider_disabled"};
  const probe=probes[provider.id];
  if(typeof probe!=="function")return {...state.get(provider.id),providerId:provider.id,status:"unknown",reason:"no_probe_adapter"};
  const version=checkVersions.get(provider.id)+1;checkVersions.set(provider.id,version);
  const started=clock(),controller=new AbortController();let timer;
  try{
   const result=await Promise.race([
    Promise.resolve().then(()=>probe({signal:controller.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort(new Error("Provider health probe timed out."));reject(new Error("Provider health probe timed out."));},timeoutMs);})
   ]);
   const healthy=result===true||result?.healthy===true;
   const record={providerId:provider.id,status:healthy?"healthy":"degraded",checkedAt:clock(),latencyMs:Math.max(0,clock()-started),reason:healthy?"ok":String(result?.reason||"probe_unhealthy").slice(0,120)};
   return await commitCheck(record,version);
  }catch(error){
   const record={providerId:provider.id,status:"unavailable",checkedAt:clock(),latencyMs:Math.max(0,clock()-started),reason:String(error?.message||error).slice(0,120)};
   return await commitCheck(record,version);
  }finally{clearTimeout(timer);}
 }
 async function runChecks({providerIds}={}){
  if(initializationPromise)await initializationPromise;
  const selected=providerIds===undefined?configured.filter(p=>p.enabled):providerIds.map(id=>{const p=configured.find(x=>x.id===safeId(id));if(!p)throw new TypeError("Unknown provider.");return p;});
  const results=new Array(selected.length);let cursor=0;
  async function worker(){while(true){const index=cursor++;if(index>=selected.length)return;results[index]=await checkOne(selected[index]);}}
  await Promise.all(Array.from({length:Math.min(concurrency,selected.length)},()=>worker()));
  return results;
 }
 function getStatus(){
  const now=clock();
  return configured.map(provider=>{
   let current=state.get(provider.id);
   const clockSkew=Number.isSafeInteger(current.checkedAt)&&current.checkedAt>now;
   if(clockSkew){
    current={...current,status:"unknown",checkedAt:0,reason:"health_data_clock_skew"};
    state.set(provider.id,current);
   }
   const stale=!current.checkedAt||now-current.checkedAt>staleAfterMs;
   return {
    providerId:provider.id,enabled:provider.enabled,
    status:stale?"stale":current.status,checkedAt:current.checkedAt,
    latencyMs:current.latencyMs,
    reason:current.reason==="health_data_clock_skew"?"health_data_clock_skew":stale?"health_data_stale":current.reason
   };
  });
 }
 return Object.freeze({initialize,runChecks,getStatus});
}
