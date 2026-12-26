import {createHash} from "node:crypto";
export function createBackupPolicy({retentionDays=30,maxBackupBytes=50*1024*1024,encryptAtRest=true,ownerApproval=true}={}){
 if(!Number.isInteger(retentionDays)||retentionDays<1||retentionDays>365)throw new TypeError("retentionDays must be 1..365");
 if(!Number.isSafeInteger(maxBackupBytes)||maxBackupBytes<1024||maxBackupBytes>500*1024*1024)throw new TypeError("backup size outside limit");
 return Object.freeze({retentionDays,maxBackupBytes,encryptAtRest:encryptAtRest===true,ownerApprovalRequired:true,ownerApproval:ownerApproval===true,restoreRequiresOwnerApproval:true,productionRestoreAllowed:false});
}
export function validateBackupManifest({bytes,sha256,createdAt,expiresAt,encrypted=false,ownerApproved=false,maxBytes=50*1024*1024,now=Date.now()}={}){
 const errors=[];
 if(!Number.isSafeInteger(bytes)||bytes<1||bytes>maxBytes)errors.push("backup-size-invalid");
 if(typeof sha256!=="string"||!/^[a-f0-9]{64}$/.test(sha256))errors.push("sha256-invalid");
 if(!Number.isSafeInteger(createdAt)||createdAt>now+60000)errors.push("createdAt-invalid");
 if(!Number.isSafeInteger(expiresAt)||expiresAt<=now)errors.push("backup-expired");
 if(!encrypted)errors.push("encryption-required");
 if(!ownerApproved)errors.push("owner-approval-required");
 return Object.freeze({valid:errors.length===0,errors,productionRestoreAllowed:false});
}
export function hashBackup(content){if(!(content instanceof Uint8Array))throw new TypeError("Uint8Array required");return createHash("sha256").update(content).digest("hex");}
