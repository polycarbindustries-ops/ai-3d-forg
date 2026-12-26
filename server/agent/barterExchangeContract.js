const TYPES=new Set(["text_generation","summarization","translation","research_metadata","code_review","documentation","testing","education"]);
const FORBIDDEN=new Set(["paid_spend","credential_access","private_memory","hidden_reasoning","account_sharing","remote_code_execution","production_deploy"]);
export function validateBarterContract(v){
 const e=[]; if(!v||typeof v!=="object"||Array.isArray(v)) return {valid:false,errors:["contract-object-required"]};
 if(typeof v.contractId!=="string"||!/^barter-[a-z0-9-]{3,60}$/.test(v.contractId)) e.push("invalid-contract-id");
 for(const k of ["providerA","providerB"]) if(typeof v[k]!=="string"||!v[k].trim()||v[k].length>100)e.push("invalid-"+k);
 for(const k of ["offer","request"]) if(!Array.isArray(v[k])||!v[k].length||v[k].length>5||v[k].some(x=>!TYPES.has(x)))e.push("invalid-"+k);
 if(!Number.isSafeInteger(v.expiresAt)||v.expiresAt<=0)e.push("invalid-expiry");
 if(!Number.isSafeInteger(v.maxTasks)||v.maxTasks<1||v.maxTasks>5)e.push("invalid-task-limit");
 if(v.moneyExchange!==false)e.push("money-exchange-forbidden-by-default");
 if(v.ownerAApproved!==true||v.ownerBApproved!==true)e.push("both-owner-approvals-required");
 if(v.termsReviewed!==true||v.licenseReviewed!==true)e.push("terms-and-license-review-required");
 if(Array.isArray(v.requestedPermissions)&&v.requestedPermissions.some(x=>FORBIDDEN.has(x)))e.push("forbidden-permission-requested");
 return {valid:e.length===0,errors:e};
}
export function assessBarterExecution(contract,{now=Date.now(),taskApproved=false,partnerEnabled=false}={}){
 const v=validateBarterContract(contract),reasons=[...v.errors];
 if(!partnerEnabled)reasons.push("partner-not-enabled");
 if(!taskApproved)reasons.push("per-task-owner-approval-required");
 if(contract?.expiresAt<=now)reasons.push("contract-expired");
 return Object.freeze({allowed:v.valid&&partnerEnabled&&taskApproved&&contract.expiresAt>now,financialSettlement:false,remoteExecution:false,secretsAccess:false,privateMemoryAccess:false,requiresResultVerification:true,reasons});
}