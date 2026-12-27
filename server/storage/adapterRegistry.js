const REMOTE_ADAPTERS=Object.freeze([
  ["cloudflare-kv","Cloudflare Workers KV"],
  ["cloudflare-r2","Cloudflare R2"],
  ["supabase","Supabase Storage"],
  ["firebase","Firebase Storage"],
  ["huggingface-datasets","Hugging Face Datasets"],
  ["google-drive","Google Drive"]
]);
export function getStorageAdapterStatuses(){
  return REMOTE_ADAPTERS.map(([id,label])=>({
    id,label,status:"skipped",enabled:false,persistent:false,
    reason:"No storage-specific authorization, account approval, and independently verified free quota are available. No network request was made."
  })).concat([{
    id:"github-actions-artifacts",label:"GitHub Actions artifacts",status:"not-runtime-storage",enabled:false,persistent:false,
    reason:"CI artifacts expire and are suitable for build delivery, not a live shared memory pool."
  }]);
}
export function buildStoragePoolStatus(){
  return {mode:"device-local-first",remoteWritesEnabled:false,remoteAdapters:getStorageAdapterStatuses(),sharedServerDatabase:false};
}
