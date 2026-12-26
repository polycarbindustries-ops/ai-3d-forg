const HEALTH_STATUSES=new Set(["unknown","healthy","degraded","unavailable"]);
function safeId(value){if(typeof value!=="string"||! /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value))throw new TypeError("Provider ID must be a safe identifier.");return value;}
function normalize(record){
 const providerId=safeId(record?.providerId),status=record?.status;
 const checkedAt=record?.checkedAt,latencyMs=record?.latencyMs;
 if(!HEALTH_STATUSES.has(status))throw new TypeError("Invalid provider health status.");
 if(!Number.isSafeInteger(checkedAt)||checkedAt<0)throw new RangeError("checkedAt is invalid.");
 if(latencyMs!==null&&(!Number.isSafeInteger(latencyMs)||latencyMs<0||latencyMs>3600000))throw new RangeError("latencyMs is invalid.");
 return {providerId,status,checkedAt,latencyMs,reason:String(record.reason||"unknown").slice(0,120)};
}
function fromRow(row){
 return normalize({providerId:row.provider_id,status:row.status,checkedAt:Number(row.checked_at),latencyMs:row.latency_ms===null?null:Number(row.latency_ms),reason:row.reason});
}
const SELECT_COLUMNS="provider_id,status,checked_at,latency_ms,reason";
export function createPostgresProviderHealthStore({pool}={}){
 if(!pool||typeof pool.query!=="function")throw new TypeError("A PostgreSQL pool is required.");
 return Object.freeze({
  async loadAll(){
   const result=await pool.query("SELECT "+SELECT_COLUMNS+" FROM titan_provider_health ORDER BY provider_id LIMIT 50");
   return (result.rows||[]).map(fromRow);
  },
  async save(input){
   const record=normalize(input);
   const result=await pool.query("INSERT INTO titan_provider_health(provider_id,status,checked_at,latency_ms,reason,updated_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(provider_id) DO UPDATE SET status=EXCLUDED.status,checked_at=EXCLUDED.checked_at,latency_ms=EXCLUDED.latency_ms,reason=EXCLUDED.reason,updated_at=EXCLUDED.updated_at WHERE EXCLUDED.checked_at >= titan_provider_health.checked_at RETURNING "+SELECT_COLUMNS,[record.providerId,record.status,record.checkedAt,record.latencyMs,record.reason,Date.now()]);
   const row=result.rows?.[0] || (await pool.query("SELECT "+SELECT_COLUMNS+" FROM titan_provider_health WHERE provider_id=$1",[record.providerId])).rows?.[0];
   if(!row)throw new Error("Persisted provider health record could not be reconciled.");
   return fromRow(row);
  }
 });
}
