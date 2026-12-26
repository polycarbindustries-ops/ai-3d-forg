const TERMINAL=new Set(["completed","cancelled","blocked"]);
export function requestCancellation(job,{requestedByOwner=false,now=Date.now()}={}){
 if(!job||typeof job.id!=="string")throw new TypeError("job required");
 if(!requestedByOwner)return Object.freeze({accepted:false,state:job.state,reason:"owner-authority-required"});
 if(TERMINAL.has(job.state))return Object.freeze({accepted:false,state:job.state,reason:"already-terminal"});
 return Object.freeze({accepted:true,state:"cancelled",cancelRequestedAt:now,reason:"owner-cancelled"});
}
export function recoverExpiredLease(job,{now=Date.now(),maxAttempts=3,backoffMs=30000}={}){
 if(!job||!Number.isSafeInteger(job.leaseExpiresAt)||!Number.isSafeInteger(job.attempts))throw new TypeError("valid leased job required");
 if(job.state!=="running"||job.leaseExpiresAt>now)return Object.freeze({action:"none",reason:"lease-not-expired"});
 if(job.attempts>=maxAttempts)return Object.freeze({action:"fail",state:"failed",reason:"retry-limit-reached"});
 return Object.freeze({action:"requeue",state:"queued",availableAt:now+Math.min(backoffMs*2**Math.max(0,job.attempts-1),300000),attempts:job.attempts+1,atLeastOnce:true});
}