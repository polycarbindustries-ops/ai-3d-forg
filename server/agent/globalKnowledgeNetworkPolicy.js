const ACCESS = new Set(["official_api","mcp_server","a2a_agent","user_export","open_dataset","licensed_dataset","public_documentation","education_provider_api"]);
const DATA = new Set(["capability_metadata","task_result","user_exported_memory","public_research","licensed_learning_content","public_educational_metadata"]);
const FORBIDDEN = new Set(["provider_private_memory","hidden_chain_of_thought","private_training_data","credentials","private_account_data","unconsented_personal_data","paywalled_content","circumvention"]);
const LICENSES = new Set(["CC0-1.0","CC-BY-4.0","CC-BY-SA-4.0","MIT","Apache-2.0","ODC-BY-1.0","public-domain","provider-terms-reviewed","user-owned-export"]);

function plainObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null); }
function boundedText(v,max,name) { if(typeof v!=="string"||!v.trim()||v.length>max) throw new TypeError(name+" is required and must be bounded."); return v.trim(); }

export function validateKnowledgeConnector(input) {
  if(!plainObject(input)) throw new TypeError("Connector manifest must be an object.");
  const allowed=new Set(["schemaVersion","connectorId","provider","access","endpoint","dataClasses","license","termsReviewed","authorization","capabilities","quotas"]);
  for(const key of Object.keys(input)) if(!allowed.has(key)) throw new TypeError("Unknown connector field: "+key);
  if(input.schemaVersion!==1) throw new TypeError("Unsupported connector schema.");
  const connectorId=boundedText(input.connectorId,64,"connectorId");
  if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(connectorId)) throw new TypeError("Invalid connector ID.");
  const provider=boundedText(input.provider,120,"provider");
  if(!ACCESS.has(input.access)) throw new TypeError("Unsupported access method.");
  let endpoint=null;
  if(input.endpoint!==undefined) {
    const url=new URL(boundedText(input.endpoint,2048,"endpoint"));
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash) throw new TypeError("Connector endpoint must be a clean HTTPS URL.");
    endpoint=url.toString();
  }
  if(!Array.isArray(input.dataClasses)||input.dataClasses.length<1||input.dataClasses.some(x=>!DATA.has(x)||FORBIDDEN.has(x))) throw new TypeError("Data classes must be explicitly permitted.");
  if(!LICENSES.has(input.license)) throw new TypeError("Recognized license or provider terms evidence is required.");
  if(input.termsReviewed!==true) throw new TypeError("Provider terms must be reviewed.");
  if(!plainObject(input.authorization)||!["public","owner_granted","user_export"].includes(input.authorization.mode)) throw new TypeError("Explicit authorization mode is required.");
  if(input.authorization.mode==="owner_granted"&&input.authorization.grantId==null) throw new TypeError("A recorded owner grant is required.");
  if(input.authorization.mode==="user_export"&&input.authorization.userConfirmed!==true) throw new TypeError("User-confirmed export is required.");
  if(!plainObject(input.quotas)||!Number.isSafeInteger(input.quotas.requestsPerHour)||input.quotas.requestsPerHour<1||input.quotas.requestsPerHour>1000||!Number.isSafeInteger(input.quotas.maxBytes)||input.quotas.maxBytes<1024||input.quotas.maxBytes>10*1024*1024) throw new TypeError("Connector quotas are outside bounded limits.");
  const capabilities=Array.isArray(input.capabilities)?input.capabilities.filter(x=>typeof x==="string"&&x.length<=80).slice(0,30):[];
  return Object.freeze({schemaVersion:1,connectorId,provider,access:input.access,endpoint,dataClasses:Object.freeze([...new Set(input.dataClasses)]),license:input.license,termsReviewed:true,authorization:Object.freeze({...input.authorization}),capabilities:Object.freeze(capabilities),quotas:Object.freeze({...input.quotas}),enabled:false,humanReviewRequired:true,trainingEligible:false,privateMemoryAccess:false,hiddenReasoningAccess:false});
}

export function assessKnowledgeImport({connector,contentType,contentBytes,licenseEvidence,consentValid=false}={}) {
  if(!connector||connector.enabled!==false) return Object.freeze({allowed:false,reason:"validated-disabled-connector-required"});
  if(!connector.dataClasses.includes(contentType)) return Object.freeze({allowed:false,reason:"data-class-not-authorized"});
  if(!Number.isSafeInteger(contentBytes)||contentBytes<1||contentBytes>connector.quotas.maxBytes) return Object.freeze({allowed:false,reason:"content-size-out-of-bounds"});
  if(!licenseEvidence||licenseEvidence.reviewed!==true||licenseEvidence.license!==connector.license) return Object.freeze({allowed:false,reason:"license-evidence-required"});
  if(connector.authorization.mode==="owner_granted"&&!connector.authorization.grantId) return Object.freeze({allowed:false,reason:"owner-grant-required"});
  if(connector.authorization.mode==="user_export"&&(!connector.authorization.userConfirmed||!consentValid)) return Object.freeze({allowed:false,reason:"user-confirmed-export-and-consent-required"});
  return Object.freeze({allowed:true,requiresProvenance:true,requiresQualityReview:true,autoTraining:false,privateMemoryAccess:false});
}

export function createKnowledgeRecord({connectorId,sourceUri,contentHash,license,observedAt,reviewState="pending"}={}) {
  boundedText(connectorId,64,"connectorId"); boundedText(sourceUri,2048,"sourceUri");
  if(typeof contentHash!=="string"||!/^[a-f0-9]{64}$/.test(contentHash)) throw new TypeError("SHA-256 content hash required.");
  if(!LICENSES.has(license)) throw new TypeError("Recognized license required.");
  if(!Number.isSafeInteger(observedAt)||observedAt<=0) throw new TypeError("Valid observedAt timestamp required.");
  if(!["pending","approved","rejected"].includes(reviewState)) throw new TypeError("Invalid review state.");
  return Object.freeze({connectorId,sourceUri,contentHash,license,observedAt,reviewState,trainingEligible:false});
}
