const MAX_PROVIDER_ID=64;
function safeId(value){
 if(typeof value!=="string"||! /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value))throw new TypeError("Provider ID must be a safe identifier.");
 return value;
}
function bounded(value,label,min,max){
 if(!Number.isSafeInteger(value)||value<min||value>max)throw new RangeError(label+" is outside allowed bounds.");
 return value;
}
async function transaction(pool,work){
 const client=await pool.connect();
 try{await client.query("BEGIN");const value=await work(client);await client.query("COMMIT");return value;}
 catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}
 finally{client.release();}
}
export function createPostgresCircuitBreakerStore({pool,clock=()=>Date.now()}={}){
 if(!pool||typeof pool.connect!=="function")throw new TypeError("A PostgreSQL pool is required.");
 return Object.freeze({
  async getState(providerId){
   providerId=safeId(providerId);
   const r=await pool.query("SELECT provider_id,failures,open_until,updated_at FROM titan_provider_circuits WHERE provider_id=$1",[providerId]);
   const row=r.rows?.[0];
   return row?{providerId:row.provider_id,failures:Number(row.failures),openUntil:Number(row.open_until),updatedAt:Number(row.updated_at)}:{providerId,failures:0,openUntil:0,updatedAt:0};
  },
  async isOpen(providerId){
   const state=await this.getState(providerId);
   return state.openUntil>clock();
  },
  async recordFailure(providerId,{failureThreshold=3,cooldownMs=30000}={}){
   providerId=safeId(providerId);failureThreshold=bounded(failureThreshold,"failureThreshold",1,100);cooldownMs=bounded(cooldownMs,"cooldownMs",1000,3600000);
   return transaction(pool,async client=>{
    const now=clock();
    await client.query("INSERT INTO titan_provider_circuits(provider_id,failures,open_until,updated_at) VALUES($1,0,0,$2) ON CONFLICT(provider_id) DO NOTHING",[providerId,now]);
    const locked=await client.query("SELECT failures FROM titan_provider_circuits WHERE provider_id=$1 FOR UPDATE",[providerId]);
    const failures=Number(locked.rows?.[0]?.failures||0)+1;
    const openUntil=failures>=failureThreshold?now+cooldownMs:0;
    await client.query("UPDATE titan_provider_circuits SET failures=$2,open_until=$3,updated_at=$4 WHERE provider_id=$1",[providerId,failures,openUntil,now]);
    return {providerId,failures,openUntil,circuitOpen:openUntil>now};
   });
  },
  async recordSuccess(providerId){
   providerId=safeId(providerId);const now=clock();
   await pool.query("INSERT INTO titan_provider_circuits(provider_id,failures,open_until,updated_at) VALUES($1,0,0,$2) ON CONFLICT(provider_id) DO UPDATE SET failures=0,open_until=0,updated_at=$2",[providerId,now]);
   return {providerId,failures:0,openUntil:0,circuitOpen:false};
  },
  async list(){
   const r=await pool.query("SELECT provider_id,failures,open_until,updated_at FROM titan_provider_circuits ORDER BY provider_id LIMIT 100");
   return (r.rows||[]).map(row=>({providerId:row.provider_id,failures:Number(row.failures),openUntil:Number(row.open_until),updatedAt:Number(row.updated_at),circuitOpen:Number(row.open_until)>clock()}));
  }
 });
}
