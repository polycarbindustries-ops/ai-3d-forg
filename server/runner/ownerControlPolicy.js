const COMMANDS=new Set(["pause_runner","resume_runner","stop_runner","cancel_job","approve_partner","revoke_partner","approve_task","reject_task","view_audit"]);
const PROTECTED=new Set(["resume_runner","approve_partner","approve_task"]);
export function authorizeOwnerCommand({command,authenticated=false,stepUpVerified=false,emergencyStop=false,targetId=null}={}){
 const reasons=[];
 if(!authenticated)reasons.push("authenticated-owner-required");
 if(!COMMANDS.has(command))reasons.push("unsupported-command");
 if(PROTECTED.has(command)&&!stepUpVerified)reasons.push("step-up-confirmation-required");
 if(emergencyStop&&command==="resume_runner")reasons.push("emergency-stop-reset-requires-separate-owner-process");
 if(["cancel_job","approve_partner","revoke_partner","approve_task","reject_task"].includes(command)&&(!targetId||typeof targetId!=="string"||targetId.length>120))reasons.push("target-id-required");
 return Object.freeze({allowed:reasons.length===0,reasons,requiresAudit:true,neverAllowsProductionDeploy:true,neverAllowsSecretRead:true});
}
export function createOwnerAuditEvent({command,actorRef, targetId=null,approved=false,at=Date.now()}={}){
 if(!COMMANDS.has(command)||typeof actorRef!=="string"||actorRef.length>100||!Number.isSafeInteger(at))throw new TypeError("invalid audit event");
 return Object.freeze({command,actorRef,targetId,approved:approved===true,at,containsSecrets:false});
}