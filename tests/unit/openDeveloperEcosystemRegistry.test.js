import test from "node:test";
import assert from "node:assert/strict";
import { listOpenDeveloperSources, getOpenDeveloperSource, validateDeveloperSourceCandidate, createDeveloperKnowledgeRecord } from "../../server/agent/openDeveloperEcosystemRegistry.js";

test("catalog covers code hosts, package registries, AI and research sources but remains disabled",()=>{
  const sources=listOpenDeveloperSources();
  for(const id of ["github","gitlab","codeberg","huggingface","npm","pypi","crates","stackexchange","arxiv","crossref"]) assert.ok(getOpenDeveloperSource(id));
  assert.ok(sources.every(source=>source.enabled===false && source.trainingEligible===false && source.codeExecutionEnabled===false));
});

test("candidate requires exact official API origin, allowed data class and license evidence",()=>{
  assert.throws(()=>validateDeveloperSourceCandidate({sourceId:"github",dataClass:"repository_metadata",sourceUrl:"https://evil.example/api",licenseId:"MIT",licenseEvidence:"https://example.org/license",revision:"abc"}),/exact official API origin/);
  assert.throws(()=>validateDeveloperSourceCandidate({sourceId:"github",dataClass:"private_messages",sourceUrl:"https://api.github.com/repos/a/b",licenseId:"MIT",licenseEvidence:"https://api.github.com/repos/a/b/license",revision:"abc"}),/Data class/);
  assert.throws(()=>validateDeveloperSourceCandidate({sourceId:"github",dataClass:"repository_metadata",sourceUrl:"https://user:pass@api.github.com/repos/a/b",licenseId:"MIT",licenseEvidence:"x",revision:"abc"}),/credential-free/);
});

test("unreviewed sources stay pending and approved candidates still cannot execute or train",()=>{
  const candidate=validateDeveloperSourceCandidate({sourceId:"github",dataClass:"repository_metadata",sourceUrl:"https://api.github.com/repos/example/project",licenseId:"MIT",licenseEvidence:"https://api.github.com/repos/example/project/license",revision:"commit-123"});
  assert.equal(candidate.status,"pending_human_review");
  const approved=validateDeveloperSourceCandidate({sourceId:"github",dataClass:"repository_metadata",sourceUrl:"https://api.github.com/repos/example/project",licenseId:"MIT",licenseEvidence:"https://api.github.com/repos/example/project/license",revision:"commit-123",termsReviewed:true,humanApproved:true,contentRequested:true});
  assert.equal(approved.contentFetchAllowed,true);
  assert.equal(approved.codeExecutionAllowed,false);
  assert.equal(approved.modelTrainingAllowed,false);
  assert.equal(approved.enabled,false);
});

test("knowledge records retain immutable provenance and remain review-only",()=>{
  const candidate=validateDeveloperSourceCandidate({sourceId:"npm",dataClass:"package_metadata",sourceUrl:"https://registry.npmjs.org/example-package",licenseId:"MIT",licenseEvidence:"https://registry.npmjs.org/example-package",revision:"1.0.0",termsReviewed:true,humanApproved:true});
  const record=createDeveloperKnowledgeRecord(candidate,{title:"Example package",summary:"Metadata-only learning note.",capturedAt:"2026-12-26T00:00:00Z"});
  assert.equal(record.provenance.sourceId,"npm");
  assert.equal(record.executable,false);
  assert.equal(record.trainingEligible,false);
});
