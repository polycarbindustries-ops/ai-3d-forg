import { randomUUID } from "node:crypto";

const MAX_DAILY_REQUESTS = 100000;
const MAX_DAILY_TOKENS = 100000000;
const MAX_DAILY_COST_MICRO_USD = 1000000000000;

function identifier(value,label,max=64){
 if(typeof value!=="string"||!value.trim()||value.trim().length>max||!/^[a-z0-9][a-z0-9._-]*$/i.test(value.trim()))throw new TypeError(label+" must be a safe identifier.");
 return value.trim();
}
function bounded(value,label,max){
 if(!Number.isSafeInteger(value)||value<0||value>max)throw new RangeError(label+" is outside configured bounds.");
 return value;
}
function costMicroUsd(tokens,rateMicroUsdPerMillion){
 return Math.ceil(tokens*rateMicroUsdPerMillion/1000000);
}
async function transaction(pool,work){
 const client=await pool.connect();
 try{await client.query("BEGIN");const result=await work(client);await client.query("COMMIT");return result;}
 catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}
 finally{client.release();}
}

/**
 * PostgreSQL-backed provider budget and usage meter.
 * Budgets are disabled by default; an authenticated owner control plane must
 * call setBudget after validating owner approval before paid inference is enabled.
 */
export function createPostgresUsageMeter({pool,clock=()=>Date.now()}={}){
 if(!pool||typeof pool.connect!=="function"||typeof pool.query!=="function")throw new TypeError("PostgreSQL pool is required.");
 function dayStart(now){const d=new Date(now);d.setUTCHours(0,0,0,0);return d.getTime();}
 return Object.freeze({
  async setBudget(input){
   const providerId=identifier(input?.providerId,"Provider ID");
   const enabled=input?.enabled===true;
   const maxRequests=bounded(input?.maxRequests??0,"maxRequests",MAX_DAILY_REQUESTS);
   const maxTokens=bounded(input?.maxTokens??0,"maxTokens",MAX_DAILY_TOKENS);
   const maxCostMicroUsd=bounded(input?.maxCostMicroUsd??0,"maxCostMicroUsd",MAX_DAILY_COST_MICRO_USD);
   const inputRate=bounded(input?.inputRateMicroUsdPerMillion??0,"input rate",MAX_DAILY_COST_MICRO_USD);
   const outputRate=bounded(input?.outputRateMicroUsdPerMillion??0,"output rate",MAX_DAILY_COST_MICRO_USD);
   if(enabled&&(!maxRequests||!maxTokens||!maxCostMicroUsd))throw new RangeError("Enabled budgets require non-zero request, token and cost caps.");
   const result=await pool.query(`INSERT INTO titan_provider_budgets
    (provider_id,enabled,max_requests,max_tokens,max_cost_micro_usd,input_rate_micro_usd_per_million,output_rate_micro_usd_per_million,updated_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(provider_id) DO UPDATE SET enabled=EXCLUDED.enabled,max_requests=EXCLUDED.max_requests,
    max_tokens=EXCLUDED.max_tokens,max_cost_micro_usd=EXCLUDED.max_cost_micro_usd,
    input_rate_micro_usd_per_million=EXCLUDED.input_rate_micro_usd_per_million,
    output_rate_micro_usd_per_million=EXCLUDED.output_rate_micro_usd_per_million,updated_at=EXCLUDED.updated_at
    RETURNING provider_id,enabled,max_requests,max_tokens,max_cost_micro_usd`,
    [providerId,enabled,maxRequests,maxTokens,maxCostMicroUsd,inputRate,outputRate,clock()]);
   return result.rows?.[0]||null;
  },
  async reserve({providerId,promptChars,maxOutputTokens,requestId=randomUUID()}={}){
   providerId=identifier(providerId,"Provider ID");
   requestId=identifier(requestId,"Request ID",120);
   const chars=bounded(promptChars,"promptChars",20000);
   const output=bounded(maxOutputTokens,"maxOutputTokens",4096);
   const inputTokens=Math.ceil(chars/3);
   const outputTokens=output;
   const now=clock(),start=dayStart(now);
   return transaction(pool,async client=>{
    const selected=await client.query("SELECT * FROM titan_provider_budgets WHERE provider_id=$1 FOR UPDATE",[providerId]);
    const b=selected.rows?.[0];
    if(!b||b.enabled!==true)return {allowed:false,reason:"provider_budget_disabled"};
    const estimate=costMicroUsd(inputTokens,Number(b.input_rate_micro_usd_per_million))+costMicroUsd(outputTokens,Number(b.output_rate_micro_usd_per_million));
    const duplicate=await client.query("SELECT reservation_id,status FROM titan_provider_usage WHERE provider_id=$1 AND request_id=$2",[providerId,requestId]);
    if(duplicate.rows?.length)return {allowed:false,reason:"duplicate_request_id",existingStatus:duplicate.rows[0].status};
    const usage=await client.query(`SELECT COUNT(*)::bigint AS requests,
      COALESCE(SUM(CASE WHEN status='settled' THEN input_tokens+output_tokens ELSE reserved_tokens END),0)::bigint AS tokens,
      COALESCE(SUM(CASE WHEN status='settled' THEN actual_cost_micro_usd ELSE reserved_cost_micro_usd END),0)::bigint AS cost
      FROM titan_provider_usage WHERE provider_id=$1 AND created_at >= $2 AND status IN ('reserved','settled')`,
      [providerId,start]);
    const u=usage.rows?.[0]||{};
    if(Number(u.requests)>=Number(b.max_requests))return {allowed:false,reason:"daily_request_budget_exceeded"};
    if(Number(u.tokens)+inputTokens+outputTokens>Number(b.max_tokens))return {allowed:false,reason:"daily_token_budget_exceeded"};
    if(Number(u.cost)+estimate>Number(b.max_cost_micro_usd))return {allowed:false,reason:"daily_cost_budget_exceeded"};
    const reservationId=randomUUID();
    await client.query(`INSERT INTO titan_provider_usage
      (reservation_id,request_id,provider_id,status,reserved_tokens,reserved_cost_micro_usd,
       input_rate_micro_usd_per_million,output_rate_micro_usd_per_million,created_at,updated_at)
      VALUES($1,$2,$3,'reserved',$4,$5,$6,$7,$8,$8)
      ON CONFLICT (provider_id,request_id) DO NOTHING`,
      [reservationId,requestId,providerId,inputTokens+outputTokens,estimate,
       Number(b.input_rate_micro_usd_per_million),Number(b.output_rate_micro_usd_per_million),now]);
    const inserted=await client.query("SELECT reservation_id FROM titan_provider_usage WHERE provider_id=$1 AND request_id=$2",[providerId,requestId]);
    if(!inserted.rows?.length)return {allowed:false,reason:"duplicate_request_id"};
    return {allowed:true,reservationId:inserted.rows[0].reservation_id,providerId,estimatedCostMicroUsd:estimate};
   });
  },
  async settle({reservationId,inputTokens=0,outputTokens=0}={}){
   reservationId=identifier(reservationId,"Reservation ID",80);
   inputTokens=bounded(inputTokens,"inputTokens",10000000);
   outputTokens=bounded(outputTokens,"outputTokens",10000000);
   return transaction(pool,async client=>{
    const lookup=await client.query("SELECT provider_id FROM titan_provider_usage WHERE reservation_id=$1",[reservationId]);
    const providerId=lookup.rows?.[0]?.provider_id;
    if(!providerId)return {settled:false,reason:"reservation_not_found"};
    const budgetResult=await client.query("SELECT * FROM titan_provider_budgets WHERE provider_id=$1 FOR UPDATE",[providerId]);
    const budget=budgetResult.rows?.[0];
    if(!budget)return {settled:false,reason:"provider_budget_missing"};
    const selected=await client.query("SELECT * FROM titan_provider_usage WHERE reservation_id=$1 FOR UPDATE",[reservationId]);
    const row=selected.rows?.[0];
    if(!row||row.status!=="reserved")return {settled:false,reason:"reservation_not_open"};
    const actual=costMicroUsd(inputTokens,Number(row.input_rate_micro_usd_per_million))+costMicroUsd(outputTokens,Number(row.output_rate_micro_usd_per_million));
    const now=clock(),start=dayStart(now);
    await client.query(`UPDATE titan_provider_usage SET status='settled',input_tokens=$2,output_tokens=$3,
      actual_cost_micro_usd=$4,updated_at=$5 WHERE reservation_id=$1`,
      [reservationId,inputTokens,outputTokens,actual,now]);
    const totals=await client.query(`SELECT COUNT(*)::bigint AS requests,
      COALESCE(SUM(input_tokens+output_tokens),0)::bigint AS tokens,
      COALESCE(SUM(actual_cost_micro_usd),0)::bigint AS cost
      FROM titan_provider_usage WHERE provider_id=$1 AND created_at >= $2 AND status='settled'`,
      [providerId,start]);
    const total=totals.rows?.[0]||{};
    const overBudget=Number(total.requests)>Number(budget.max_requests)||
      Number(total.tokens)>Number(budget.max_tokens)||
      Number(total.cost)>Number(budget.max_cost_micro_usd);
    if(overBudget){
      await client.query("UPDATE titan_provider_budgets SET enabled=FALSE,updated_at=$2 WHERE provider_id=$1",[providerId,now]);
    }
    return {settled:true,overBudget,suspended:overBudget,actualTokens:inputTokens+outputTokens,actualCostMicroUsd:actual};
   });
  },
  async release(reservationId){
   reservationId=identifier(reservationId,"Reservation ID",80);
   const r=await pool.query("UPDATE titan_provider_usage SET status='released',updated_at=$2 WHERE reservation_id=$1 AND status='reserved'",[reservationId,clock()]);
   return r.rowCount===1;
  },
  async getStaleReservations(providerId,olderThanMs=30*60*1000){
   providerId=identifier(providerId,"Provider ID");
   if(!Number.isSafeInteger(olderThanMs)||olderThanMs<60_000||olderThanMs>7*24*60*60*1000)throw new RangeError("olderThanMs must be between one minute and seven days.");
   const cutoff=clock()-olderThanMs;
   const r=await pool.query("SELECT reservation_id,request_id,created_at,reserved_tokens,reserved_cost_micro_usd FROM titan_provider_usage WHERE provider_id=$1 AND status='reserved' AND created_at <= $2 ORDER BY created_at ASC LIMIT 100",[providerId,cutoff]);
   return r.rows||[];
  },
  async getUsage(providerId){
   providerId=identifier(providerId,"Provider ID");
   const start=dayStart(clock());
   const r=await pool.query(`SELECT provider_id,COUNT(*)::bigint AS requests,
     COALESCE(SUM(input_tokens),0)::bigint AS input_tokens,
     COALESCE(SUM(output_tokens),0)::bigint AS output_tokens,
     COALESCE(SUM(actual_cost_micro_usd),0)::bigint AS actual_cost_micro_usd
     FROM titan_provider_usage WHERE provider_id=$1 AND created_at >= $2 AND status='settled'
     GROUP BY provider_id`,[providerId,start]);
   return r.rows?.[0]||{provider_id:providerId,requests:0,input_tokens:0,output_tokens:0,actual_cost_micro_usd:0};
  }
 });
}
