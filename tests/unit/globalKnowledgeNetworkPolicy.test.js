import test from "node:test";
import assert from "node:assert/strict";
import { validateKnowledgeConnector, assessKnowledgeImport, createKnowledgeRecord } from "../../server/agent/globalKnowledgeNetworkPolicy.js";

const base={schemaVersion:1,connectorId:"provider.alpha",provider:"Example AI",access:"official_api",endpoint:"https://api.example.org/v1",dataClasses:["task_result","capability_metadata"],license:"provider-terms-reviewed",termsReviewed:true,authorization:{mode:"owner_granted",grantId:"grant-123"},quotas:{requestsPerHour:20,maxBytes:100000}};
test("valid connector defaults disabled and denies private memory or hidden reasoning",()=>{
 const c=validateKnowledgeConnector(base);
 assert.equal(c.enabled,false); assert.equal(c.privateMemoryAccess,false); assert.equal(c.hiddenReasoningAccess,false); assert.equal(c.trainingEligible,false);
});
test("rejects unknown, private, unlicensed and unapproved connector data",()=>{
 assert.throws(()=>validateKnowledgeConnector({...base,dataClasses:["provider_private_memory"]}),/explicitly permitted/);
 assert.throws(()=>validateKnowledgeConnector({...base,license:"unknown"}),/Recognized license/);
 assert.throws(()=>validateKnowledgeConnector({...base,termsReviewed:false}),/terms/);
 assert.throws(()=>validateKnowledgeConnector({...base,endpoint:"http://example.org"}),/HTTPS/);
 assert.throws(()=>validateKnowledgeConnector({...base,unexpected:true}),/Unknown connector field/);
});
test("imports require source license evidence, bounds and explicit user confirmation",()=>{
 const c=validateKnowledgeConnector(base);
 assert.equal(assessKnowledgeImport({connector:c,contentType:"task_result",contentBytes:200,licenseEvidence:{reviewed:true,license:c.license}}).allowed,true);
 assert.equal(assessKnowledgeImport({connector:c,contentType:"task_result",contentBytes:200,licenseEvidence:{reviewed:false,license:c.license}}).reason,"license-evidence-required");
 const exported=validateKnowledgeConnector({...base,connectorId:"provider.export",access:"user_export",authorization:{mode:"user_export",userConfirmed:true}});
 assert.equal(assessKnowledgeImport({connector:exported,contentType:"task_result",contentBytes:200,licenseEvidence:{reviewed:true,license:exported.license}}).reason,"user-confirmed-export-and-consent-required");
});
test("knowledge records retain provenance and require SHA-256",()=>{
 const record=createKnowledgeRecord({connectorId:"provider.alpha",sourceUri:"https://example.org/doc",contentHash:"a".repeat(64),license:"CC-BY-4.0",observedAt:1000});
 assert.equal(record.reviewState,"pending"); assert.equal(record.trainingEligible,false);
 assert.throws(()=>createKnowledgeRecord({connectorId:"provider.alpha",sourceUri:"https://example.org/doc",contentHash:"bad",license:"CC-BY-4.0",observedAt:1000}),/SHA-256/);
});
