import {localCacheStats,LOCAL_CACHE_LIMIT} from "../localFirstStore.js";

const REMOTE_ADAPTERS = Object.freeze([
  ["cloudflare-kv","Cloudflare Workers KV"],
  ["cloudflare-r2","Cloudflare R2"],
  ["supabase","Supabase Storage"],
  ["firebase","Firebase Storage"],
  ["huggingface-datasets","Hugging Face Datasets"],
  ["google-drive","Google Drive"]
]);

export function createStorageAdapterRegistry(){
  const adapters=[
    {id:"indexeddb",label:"IndexedDB",kind:"device-local",status:"available",persistent:true},
    {id:"localstorage-fallback",label:"localStorage fallback",kind:"device-local",status:"available",persistent:true},
    {id:"cache-api",label:"Cache API / Service Worker",kind:"device-local",status:"browser-dependent",persistent:true},
    ...REMOTE_ADAPTERS.map(([id,label])=>({id,label,kind:"remote",status:"skipped",persistent:false,reason:"No storage-specific authorization, independently verified free quota, and account approval are configured. No network call was attempted."})),
    {id:"github-actions-artifacts",label:"GitHub Actions artifacts",kind:"build-artifact",status:"not-runtime-storage",persistent:false,reason:"Short-lived CI artifacts are for build delivery, not a live shared cache pool."}
  ];
  return Object.freeze({
    adapters:Object.freeze(adapters),
    async snapshot(){
      let local={available:false,reason:"Local storage stats unavailable."};
      try{local={available:true,...await localCacheStats()};}catch(error){local.reason=error.message;}
      return {mode:"device-local-first",local,remote:adapters.filter(item=>item.kind==="remote"),remoteWritesEnabled:false,decisionPolicy:"advisory-only"};
    }
  });
}
export const storageAdapterRegistry=createStorageAdapterRegistry();
export {LOCAL_CACHE_LIMIT};
