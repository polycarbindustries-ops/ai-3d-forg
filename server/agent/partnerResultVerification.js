import {createHash} from "node:crypto";
const STATES=new Set(["pending","accepted","rejected","needs_revision"]);
export function verifyPartnerResult({expectedHash,content,requiredChecks=[],checkResults={},reviewerApproved=false}={}){
 const errors=[];
 if(typeof content!=="string"||content.length>200000)errors.push("bounded-text-result-required");
 if(typeof expectedHash!=="string"||!/^[a-f0-9]{64}$/.test(expectedHash))errors.push("valid-expected-sha256-required");
 const actualHash=typeof content==="string"?createHash("sha256").update(content).digest("hex"):null;
 if(actualHash&&expectedHash&&actualHash!==expectedHash)errors.push("result-hash-mismatch");
 if(!Array.isArray(requiredChecks)||requiredChecks.length>20||requiredChecks.some(x=>typeof x!=="string"||x.length>80))errors.push("invalid-check-list");
 for(const check of requiredChecks||[])if(checkResults?.[check]!==true)errors.push("check-not-passed:"+check);
 if(reviewerApproved!==true)errors.push("human-review-required");
 return Object.freeze({valid:errors.length===0,accepted:errors.length===0,actualHash,errors});
}
export function updatePartnerReputation(current,{outcome,verified=false}={}){
 if(!Number.isFinite(current)||current<0||current>100)throw new TypeError("reputation must be 0..100");
 if(!["success","failure","neutral"].includes(outcome))throw new TypeError("invalid outcome");
 if(outcome==="success"&&!verified)throw new TypeError("success requires verified result");
 const delta=outcome==="success"?2:outcome==="failure"?-5:0;
 return Math.max(0,Math.min(100,current+delta));
}
export function validateReviewState(state){return STATES.has(state);}
