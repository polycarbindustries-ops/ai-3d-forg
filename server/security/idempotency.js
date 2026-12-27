const DEFAULT_TTL_MS=10*60*1000;
const DEFAULT_MAX_ENTRIES=500;
const KEY_PATTERN=/^[A-Za-z0-9._:-]{8,128}$/;

export function createIdempotencyRegistry({ttlMs=DEFAULT_TTL_MS,maxEntries=DEFAULT_MAX_ENTRIES,now=()=>Date.now()}={}){
  const entries=new Map();
  function sweep(){
    const time=now();
    for(const [key,entry] of entries){
      if(!entry.inFlight&&entry.expiresAt<=time)entries.delete(key);
    }
    if(entries.size>=maxEntries){
      for(const [key,entry] of entries){
        if(!entry.inFlight){entries.delete(key);if(entries.size<maxEntries)break;}
      }
    }
  }
  async function run(key,fingerprint,operation){
    if(!key)return {result:await operation(),replayed:false};
    if(typeof key!=="string"||!KEY_PATTERN.test(key))return {result:{status:400,body:{success:false,code:"INVALID_IDEMPOTENCY_KEY"}},replayed:false};
    if(typeof fingerprint!=="string"||fingerprint.length>128)return {result:{status:400,body:{success:false,code:"INVALID_IDEMPOTENCY_FINGERPRINT"}},replayed:false};
    sweep();
    const existing=entries.get(key);
    if(existing){
      if(existing.fingerprint!==fingerprint)return {result:{status:409,body:{success:false,code:"IDEMPOTENCY_KEY_REUSED",error:"This request key was already used for a different payload."}},replayed:false};
      const result=existing.inFlight?await existing.promise:existing.result;
      return {result,replayed:true};
    }
    if(entries.size>=maxEntries)return {result:{status:503,body:{success:false,code:"IDEMPOTENCY_CAPACITY_BUSY",error:"Request deduplication is temporarily at capacity."}},replayed:false};
    const entry={fingerprint,inFlight:true,expiresAt:now()+ttlMs,promise:null,result:null};
    entry.promise=Promise.resolve().then(operation).then(result=>{
      entry.inFlight=false;
      if(result&&Number(result.status)>=200&&Number(result.status)<300){
        entry.result=result;entry.expiresAt=now()+ttlMs;
      }else entries.delete(key);
      return result;
    }).catch(error=>{entries.delete(key);throw error;});
    entries.set(key,entry);
    return {result:await entry.promise,replayed:false};
  }
  return {run,size:()=>entries.size,clear:()=>entries.clear()};
}
