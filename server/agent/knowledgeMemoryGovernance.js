import {createHash} from "node:crypto";
const TYPES=new Set(["public_research","licensed_learning_content","owner_authored_note","verified_task_result"]);
const FORBIDDEN=new Set(["private_provider_memory","hidden_reasoning","credentials","private_account_data","unconsented_personal_data"]);
export function assessMemoryWrite({dataClass,licenseReviewed=false,consent=false,sourceVerified=false,trainingRequested=false}={}){
 const allowed=TYPES.has(dataClass)&&!FORBIDDEN.has(dataClass)&&licenseReviewed&&sourceVerified&&(dataClass!=="owner_authored_note"||consent);
 return Object.freeze({allowed,reason:allowed?"approved-for-review":"source-license-consent-or-class-gate-failed",requiresHumanReview:true,trainingEligible:false,trainingRequestedRejected:trainingRequested,privateMemoryAccess:false});
}
export function createMemoryRecord({content,sourceUri,dataClass,expiresAt,licenseReviewed=false,sourceVerified=false,consent=false,now=Date.now()}={}){
 const gate=assessMemoryWrite({dataClass,licenseReviewed,sourceVerified,consent});
 if(!gate.allowed)throw new TypeError(gate.reason);
 if(typeof content!=="string"||!content.trim()||content.length>50000)throw new TypeError("bounded content required");
 const u=new URL(sourceUri);if(u.protocol!=="https:"||u.username||u.password)throw new TypeError("HTTPS provenance required");
 if(!Number.isSafeInteger(expiresAt)||expiresAt<=now||expiresAt>now+365*86400000)throw new TypeError("expiry must be within one year");
 return Object.freeze({dataClass,sourceUri:u.toString(),contentHash:createHash("sha256").update(content).digest("hex"),createdAt:now,expiresAt,reviewState:"pending",trainingEligible:false});
}