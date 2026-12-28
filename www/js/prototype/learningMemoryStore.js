import {createCorrection} from "./learningMemoryCore.js";
const DB_NAME="titan-learning-memory-v1",STORE="corrections",VERSION=1,KEY="titan-learning-memory-fallback-v1",MAX_ENTRIES=200;
function openDb(){
 if(!globalThis.indexedDB)return Promise.reject(new Error("IndexedDB unavailable"));
 return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,VERSION);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("IndexedDB open failed"));});
}
function transact(mode,work){return openDb().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let value;try{value=work(store);}catch(error){db.close();reject(error);return;}tx.oncomplete=()=>{db.close();resolve(value);};tx.onerror=()=>{db.close();reject(tx.error||new Error("IndexedDB transaction failed"));};tx.onabort=()=>{db.close();reject(tx.error||new Error("IndexedDB transaction aborted"));};}));}
function req(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
function fallbackRead(){try{const data=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(data)?data:[];}catch{return [];}}
function fallbackWrite(rows){try{localStorage.setItem(KEY,JSON.stringify(rows.slice(-MAX_ENTRIES)));return true;}catch{return false;}}
export async function listCorrections(){
 try{return (await transact("readonly",store=>req(store.getAll()))).sort((a,b)=>b.t-a.t);}
 catch{return fallbackRead().sort((a,b)=>b.t-a.t);}
}
export async function saveCorrection(input){
 const entry=createCorrection(input);
 try{const all=await listCorrections();const rows=[entry,...all.filter(x=>x.id!==entry.id)].slice(0,MAX_ENTRIES);await transact("readwrite",store=>{store.put(entry);for(const old of all.slice(MAX_ENTRIES-1))store.delete(old.id);});return {entry,storage:"indexeddb",count:rows.length};}
 catch(error){const rows=[entry,...fallbackRead().filter(x=>x.id!==entry.id)].slice(0,MAX_ENTRIES);if(!fallbackWrite(rows))throw new Error("Local memory storage unavailable: "+error.message);return {entry,storage:"localstorage",count:rows.length};}
}
export async function updateCorrection(id,patch={}){
 const rows=await listCorrections(),old=rows.find(x=>x.id===id);if(!old)throw new Error("Learned rule not found");
 const next=createCorrection({id,context:old.c,answer:old.a,correction:patch.correction??old.x,rule:patch.rule??patch.correction??old.r},old.t);
 try{await transact("readwrite",store=>store.put(next));}
 catch{const fallback=fallbackRead().map(x=>x.id===id?next:x);if(!fallbackWrite(fallback))throw new Error("Could not update local memory");}
 return next;
}
export async function deleteCorrection(id){
 try{await transact("readwrite",store=>store.delete(id));}
 catch{const rows=fallbackRead().filter(x=>x.id!==id);if(!fallbackWrite(rows))throw new Error("Could not delete local memory");}
 return true;
}
