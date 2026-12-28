const DB_NAME="titan-local-first-v1",DB_VERSION=1,STORE="entries";
export const LOCAL_CACHE_LIMIT=24*1024*1024;
export const LOCAL_ASSET_LIMIT=12*1024*1024;
export const LOCAL_QUEUE_LIMIT=100;
function openDb(){
  if(!globalThis.indexedDB)return Promise.reject(new Error("IndexedDB unavailable"));
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,DB_VERSION);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE)){const store=db.createObjectStore(STORE,{keyPath:"id"});store.createIndex("kind","kind",{unique:false});store.createIndex("lastUsedAt","lastUsedAt",{unique:false});}};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("IndexedDB open failed"));
  });
}
async function withStore(mode,work){
  const db=await openDb();
  try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let result;try{result=work(store,tx);}catch(error){reject(error);return;}tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error||new Error("IndexedDB transaction failed"));tx.onabort=()=>reject(tx.error||new Error("IndexedDB transaction aborted"));});}
  finally{db.close();}
}
function requestValue(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
export function cacheEvictionPlan(items,incomingBytes,limit=LOCAL_CACHE_LIMIT){
  const rows=Array.isArray(items)?items.map(x=>({...x})).sort((a,b)=>(a.lastUsedAt||a.createdAt||0)-(b.lastUsedAt||b.createdAt||0)):[];
  let total=rows.reduce((sum,x)=>sum+Math.max(0,Number(x.bytes)||0),0),evict=[];
  while(total+incomingBytes>limit&&rows.length){const item=rows.shift();total-=Math.max(0,Number(item.bytes)||0);evict.push(item.id);}
  return {evict,canFit:incomingBytes<=limit&&total+incomingBytes<=limit,remainingBytes:total};
}
async function allEntries(){return withStore("readonly",store=>requestValue(store.getAll()));}
async function putEntry(entry){
  const entries=await allEntries(),assets=entries.filter(x=>x.kind==="asset");
  const plan=cacheEvictionPlan(assets.filter(x=>x.id!==entry.id),entry.bytes||0);
  if(!plan.canFit)throw new Error("Local cache budget exceeded");
  await withStore("readwrite",store=>{for(const id of plan.evict)store.delete(id);store.put(entry);});
  return {saved:true,evicted:plan.evict.length};
}
export async function putAsset(id,blob,metadata={}){
  if(!(blob instanceof Blob)||!id||typeof id!=="string")throw new Error("Invalid local asset");
  if(blob.size>LOCAL_ASSET_LIMIT)throw new Error("3D preview exceeds 12 MB local cache limit");
  const entries=(await allEntries()).filter(x=>x.kind==="asset"&&x.id!==id);
  const plan=cacheEvictionPlan(entries,blob.size);
  if(!plan.canFit)throw new Error("Local cache is full; remove an older preview first");
  await withStore("readwrite",store=>{for(const key of plan.evict)store.delete(key);store.put({id,kind:"asset",blob,bytes:blob.size,name:String(metadata.name||id).slice(0,160),mime:String(blob.type||"application/octet-stream"),createdAt:Date.now(),lastUsedAt:Date.now()});});
  return {saved:true,evicted:plan.evict.length,bytes:blob.size};
}
export async function getAsset(id){
  const item=(await withStore("readonly",store=>requestValue(store.get(id))));
  if(!item||item.kind!=="asset")return null;
  item.lastUsedAt=Date.now();
  await withStore("readwrite",store=>store.put(item));
  return item;
}
export async function listAssets(){return (await allEntries()).filter(x=>x.kind==="asset").sort((a,b)=>b.lastUsedAt-a.lastUsedAt).map(({id,name,bytes,mime,lastUsedAt})=>({id,name,bytes,mime,lastUsedAt}));}
export async function removeAsset(id){return withStore("readwrite",store=>store.delete(id));}
const QUEUE_FALLBACK_KEY="titan-offline-chat-queue-v1";
function readQueueFallback(){try{const value=JSON.parse(localStorage.getItem(QUEUE_FALLBACK_KEY)||"[]");return Array.isArray(value)?value:[];}catch{return [];}}
function writeQueueFallback(items){try{localStorage.setItem(QUEUE_FALLBACK_KEY,JSON.stringify(items));return true;}catch{return false;}}
export async function enqueueChat(item){
  if(!item||typeof item.id!=="string"||typeof item.conversationId!=="string"||!Array.isArray(item.messages))throw new Error("Invalid queued chat request");
  const bytes=new TextEncoder().encode(JSON.stringify(item)).length;
  if(bytes>256*1024)throw new Error("Queued chat payload exceeds 256 KB");
  try{
    const entries=await allEntries(),queue=entries.filter(x=>x.kind==="chat-queue").sort((a,b)=>a.createdAt-b.createdAt);
    if(queue.length+readQueueFallback().length>=LOCAL_QUEUE_LIMIT)throw new Error("Offline queue is full (100 requests)");
    await putEntry({id:item.id,kind:"chat-queue",...item,bytes,createdAt:Date.now(),lastUsedAt:Date.now()});
    return {queued:true,position:queue.length+1,storage:"indexeddb"};
  }catch(error){
    if(error.message==="Offline queue is full (100 requests)")throw error;
    const fallback=readQueueFallback();
    if(fallback.length>=LOCAL_QUEUE_LIMIT||!writeQueueFallback([...fallback,{...item,kind:"chat-queue",bytes}]))throw error;
    return {queued:true,position:fallback.length+1,storage:"localstorage"};
  }
}
export async function listQueuedChats(){let indexed=[];try{indexed=(await allEntries()).filter(x=>x.kind==="chat-queue");}catch{}const merged=new Map([...indexed,...readQueueFallback()].map(item=>[item.id,item]));return [...merged.values()].sort((a,b)=>a.createdAt-b.createdAt);}
export async function updateQueuedChat(id,patch={}){
  const safe={attempts:Math.max(0,Math.min(100,Number(patch.attempts)||0)),nextAttemptAt:Math.max(0,Number(patch.nextAttemptAt)||0),lastAttemptAt:Math.max(0,Number(patch.lastAttemptAt)||0)};
  let updated=false;
  try{const item=await withStore("readonly",store=>requestValue(store.get(id)));if(item?.kind==="chat-queue"){await withStore("readwrite",store=>store.put({...item,...safe}));updated=true;}}catch{}
  const fallback=readQueueFallback().map(item=>{if(item.id!==id)return item;updated=true;return {...item,...safe};});
  writeQueueFallback(fallback);
  return updated;
}
export async function removeQueuedChat(id){try{await withStore("readwrite",store=>store.delete(id));}catch{}writeQueueFallback(readQueueFallback().filter(item=>item.id!==id));}
export function queueRetryDelayMs(attempts){
  const n=Math.max(0,Math.min(10,Number(attempts)||0));
  return Math.min(5*60*1000,10000*(2**n));
}
export async function localCacheStats(){const entries=await allEntries();const assets=entries.filter(x=>x.kind==="asset");const queue=entries.filter(x=>x.kind==="chat-queue");return {assetCount:assets.length,assetBytes:assets.reduce((n,x)=>n+x.bytes,0),queuedChats:queue.length,queueBytes:queue.reduce((n,x)=>n+x.bytes,0),limitBytes:LOCAL_CACHE_LIMIT};}
export function createQueuedChat(conversationId,messages,id=null){
  const queueId=id||globalThis.crypto?.randomUUID?.()||"queue-"+Date.now()+"-"+Math.random().toString(36).slice(2);
  if(typeof queueId!=="string"||!/^[A-Za-z0-9._:-]{8,128}$/.test(queueId))throw new Error("Invalid queue idempotency key");
  return {id:queueId,conversationId,messages:messages.slice(-20).map(m=>({role:m.role,content:String(m.content).slice(0,4000)})),createdAt:Date.now(),attempts:0,nextAttemptAt:0,lastAttemptAt:0};
}

const QUEUE_3D_FALLBACK_KEY="titan-offline-3d-queue-v1";
function read3DQueueFallback(){
  try{
    const rows=JSON.parse(globalThis.localStorage?.getItem(QUEUE_3D_FALLBACK_KEY)||"[]");
    return Array.isArray(rows)?rows.map(row=>({...row,file:row.fileBase64?base64ToBlob(row.fileBase64,row.fileType):null})): [];
  }catch{return [];}
}
function write3DQueueFallback(rows){
  if(!globalThis.localStorage)return false;
  try{
    const safe=rows.map(({file,...row})=>row);
    globalThis.localStorage?.setItem(QUEUE_3D_FALLBACK_KEY,JSON.stringify(safe));
    return true;
  }catch{return false;}
}
function blobToBase64(blob){
  return blob.arrayBuffer().then(buffer=>{
    const bytes=new Uint8Array(buffer);let binary="";
    for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
    return btoa(binary);
  });
}
function base64ToBlob(value,type){
  const binary=atob(value),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return new Blob([bytes],{type:type||"application/octet-stream"});
}
export async function enqueue3DJob(file,{kind="image-relief",name="",id=null}={}){
  if(!(file instanceof Blob)||!String(file.type||"").startsWith("image/"))throw new Error("Invalid queued 3D image.");
  if(file.size>7*1024*1024)throw new Error("Queued 3D image exceeds 7 MB.");
  const jobId=id||globalThis.crypto?.randomUUID?.()||"3d-"+Date.now()+"-"+Math.random().toString(36).slice(2);
  const record={id:jobId,kind:"3d-queue",jobKind:String(kind).slice(0,40),file,name:String(name||file.name||"queued-image").slice(0,160),bytes:file.size,attempts:0,nextAttemptAt:0,createdAt:Date.now(),lastUsedAt:Date.now()};
  try{
    const queue=(await allEntries()).filter(x=>x.kind==="3d-queue");
    if(queue.length>=LOCAL_QUEUE_LIMIT)throw new Error("3D offline queue is full (100 jobs).");
    await putEntry(record);
    return {queued:true,id:jobId,position:queue.length+1,storage:"indexeddb"};
  }catch(error){
    if(error.message==="3D offline queue is full (100 jobs).")throw error;
    const fallback=read3DQueueFallback();
    if(fallback.length>=LOCAL_QUEUE_LIMIT)throw new Error("3D offline queue is full (100 jobs).");
    const fileBase64=await blobToBase64(file);
    const saved=write3DQueueFallback([...fallback,{...record,file:null,fileBase64,fileType:file.type}]);
    if(!saved)throw new Error("IndexedDB unavailable and localStorage could not persist this image. Free device storage and retry.");
    return {queued:true,id:jobId,position:fallback.length+1,storage:"localstorage"};
  }
}
export async function listQueued3DJobs(){
  let indexed=[];
  try{indexed=(await allEntries()).filter(x=>x.kind==="3d-queue");}catch{}
  const merged=new Map([...indexed,...read3DQueueFallback()].map(item=>[item.id,item]));
  return [...merged.values()].sort((a,b)=>a.createdAt-b.createdAt);
}
export async function updateQueued3DJob(id,patch={}){
  let item=null;
  try{item=await withStore("readonly",store=>requestValue(store.get(id)));}catch{}
  if(item?.kind==="3d-queue"){
    const attempts=Math.max(0,Math.min(10,Number(patch.attempts??item.attempts)||0));
    const nextAttemptAt=Math.max(0,Number(patch.nextAttemptAt)||0);
    await withStore("readwrite",store=>store.put({...item,attempts,nextAttemptAt,lastAttemptAt:Date.now()}));
    return true;
  }
  const fallback=read3DQueueFallback();let updated=false;
  const rows=fallback.map(row=>{if(row.id!==id)return row;updated=true;return {...row,attempts:Math.max(0,Math.min(10,Number(patch.attempts??row.attempts)||0)),nextAttemptAt:Math.max(0,Number(patch.nextAttemptAt)||0),lastAttemptAt:Date.now()};});
  return updated&&write3DQueueFallback(rows);
}
export async function removeQueued3DJob(id){
  let removed=false;
  try{await withStore("readwrite",store=>store.delete(id));removed=true;}catch{}
  const fallback=read3DQueueFallback();const remaining=fallback.filter(item=>item.id!==id);
  if(remaining.length!==fallback.length){write3DQueueFallback(remaining);removed=true;}
  return removed;
}


const SPRINT_INTENT_FALLBACK_KEY="titan-sprint-intent-queue-v1";
const SPRINT_INTENT_ACTIONS=new Set(["start","resume","pause","next-step"]);
function readSprintIntentFallback(){try{const value=JSON.parse(globalThis.localStorage?.getItem(SPRINT_INTENT_FALLBACK_KEY)||"[]");return Array.isArray(value)?value:[];}catch{return [];}}
function writeSprintIntentFallback(rows){try{globalThis.localStorage?.setItem(SPRINT_INTENT_FALLBACK_KEY,JSON.stringify(rows));return true;}catch{return false;}}
export async function enqueueSprintIntent(action,{id=null,createdAt=Date.now()}={}){
  if(!SPRINT_INTENT_ACTIONS.has(action))throw new Error("Unsupported sprint intent.");
  const intentId=id||globalThis.crypto?.randomUUID?.()||"sprint-"+Date.now()+"-"+Math.random().toString(36).slice(2);
  if(typeof intentId!=="string"||!/^[A-Za-z0-9._:-]{8,128}$/.test(intentId))throw new Error("Invalid sprint intent idempotency key.");
  const record={id:intentId,kind:"sprint-intent",action,createdAt:Number(createdAt)||Date.now(),attempts:0,nextAttemptAt:0,lastAttemptAt:0};
  try{
    const rows=(await allEntries()).filter(x=>x.kind==="sprint-intent");
    const fallback=readSprintIntentFallback();
    if(rows.length+fallback.length>=LOCAL_QUEUE_LIMIT)throw new Error("Sprint offline queue is full.");
    await putEntry(record);
    return {queued:true,id:intentId,position:rows.length+fallback.length+1,storage:"indexeddb"};
  }catch(error){
    if(error.message==="Sprint offline queue is full.")throw error;
    const fallback=readSprintIntentFallback();
    if(fallback.length>=LOCAL_QUEUE_LIMIT)throw new Error("Sprint offline queue is full.");
    if(!writeSprintIntentFallback([...fallback,record]))throw new Error("IndexedDB unavailable and localStorage could not persist sprint intent.");
    return {queued:true,id:intentId,position:fallback.length+1,storage:"localstorage"};
  }
}
export async function listQueuedSprintIntents(){
  let indexed=[];try{indexed=(await allEntries()).filter(x=>x.kind==="sprint-intent");}catch{}
  const merged=new Map([...indexed,...readSprintIntentFallback()].map(item=>[item.id,item]));
  return [...merged.values()].sort((a,b)=>a.createdAt-b.createdAt);
}
export async function updateQueuedSprintIntent(id,patch={}){
  const safe={attempts:Math.max(0,Math.min(10,Number(patch.attempts)||0)),nextAttemptAt:Math.max(0,Number(patch.nextAttemptAt)||0),lastAttemptAt:Date.now()};
  let updated=false;
  try{const item=await withStore("readonly",store=>requestValue(store.get(id)));if(item?.kind==="sprint-intent"){await withStore("readwrite",store=>store.put({...item,...safe}));updated=true;}}catch{}
  const fallback=readSprintIntentFallback().map(item=>{if(item.id!==id)return item;updated=true;return {...item,...safe};});
  if(fallback.length)writeSprintIntentFallback(fallback);
  return updated;
}
export async function removeQueuedSprintIntent(id){
  let removed=false;try{await withStore("readwrite",store=>store.delete(id));removed=true;}catch{}
  const fallback=readSprintIntentFallback(),remaining=fallback.filter(item=>item.id!==id);
  if(remaining.length!==fallback.length){writeSprintIntentFallback(remaining);removed=true;}
  return removed;
}
