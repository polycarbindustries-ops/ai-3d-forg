const SOURCES = [
  { id:"github", name:"GitHub", kind:"source_code", apiOrigin:"https://api.github.com", access:"official_api", dataClasses:["repository_metadata","license_metadata","release_metadata"], licenseRequired:true },
  { id:"gitlab", name:"GitLab", kind:"source_code", apiOrigin:"https://gitlab.com/api/v4", access:"official_api", dataClasses:["project_metadata","license_metadata","release_metadata"], licenseRequired:true },
  { id:"codeberg", name:"Codeberg", kind:"source_code", apiOrigin:"https://codeberg.org/api/v1", access:"official_api", dataClasses:["repository_metadata","license_metadata"], licenseRequired:true },
  { id:"huggingface", name:"Hugging Face Hub", kind:"ai_models_datasets", apiOrigin:"https://huggingface.co/api", access:"official_api", dataClasses:["model_metadata","dataset_metadata","license_metadata"], licenseRequired:true },
  { id:"npm", name:"npm Registry", kind:"package_registry", apiOrigin:"https://registry.npmjs.org", access:"official_api", dataClasses:["package_metadata","version_metadata","license_metadata"], licenseRequired:true },
  { id:"pypi", name:"Python Package Index", kind:"package_registry", apiOrigin:"https://pypi.org/pypi", access:"official_api", dataClasses:["package_metadata","release_metadata","license_metadata"], licenseRequired:true },
  { id:"crates", name:"crates.io", kind:"package_registry", apiOrigin:"https://crates.io/api/v1", access:"official_api", dataClasses:["package_metadata","version_metadata","license_metadata"], licenseRequired:true },
  { id:"stackexchange", name:"Stack Exchange", kind:"developer_knowledge", apiOrigin:"https://api.stackexchange.com/2.3", access:"official_api", dataClasses:["question_metadata","answer_metadata","tag_metadata"], licenseRequired:true, attributionRequired:true },
  { id:"arxiv", name:"arXiv", kind:"research", apiOrigin:"https://export.arxiv.org/api", access:"official_api", dataClasses:["paper_metadata","abstract"], licenseRequired:true },
  { id:"crossref", name:"Crossref", kind:"research", apiOrigin:"https://api.crossref.org", access:"official_api", dataClasses:["publication_metadata"], licenseRequired:true }
].map(source => Object.freeze({
  ...source,
  enabled:false,
  humanReviewOnly:true,
  trainingEligible:false,
  contentFetchEnabled:false,
  codeExecutionEnabled:false
}));

const SOURCE_BY_ID = new Map(SOURCES.map(source => [source.id, source]));
const LICENSE_ID = /^[A-Za-z0-9.+-]{2,80}$/;
const HASH = /^[a-f0-9]{64}$/;

function boundedString(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(label + " must be a non-empty bounded string.");
  return value.trim();
}

export function listOpenDeveloperSources() {
  return SOURCES;
}

export function getOpenDeveloperSource(sourceId) {
  return SOURCE_BY_ID.get(sourceId) ?? null;
}

export function validateDeveloperSourceCandidate(input = {}) {
  const source = SOURCE_BY_ID.get(input.sourceId);
  if (!source) throw new TypeError("Unknown developer ecosystem source.");
  const dataClass = boundedString(input.dataClass, 60, "dataClass");
  if (!source.dataClasses.includes(dataClass)) throw new TypeError("Data class is not permitted for this source.");
  const sourceUrl = boundedString(input.sourceUrl, 2048, "sourceUrl");
  let parsed;
  try { parsed = new URL(sourceUrl); } catch { throw new TypeError("sourceUrl must be a valid URL."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) throw new TypeError("Only credential-free standard HTTPS source URLs are accepted.");
  const apiOrigin = new URL(source.apiOrigin);
  if (parsed.origin !== apiOrigin.origin) throw new TypeError("Candidate URL must use the source's exact official API origin.");
  const licenseId = boundedString(input.licenseId, 80, "licenseId");
  if (!LICENSE_ID.test(licenseId)) throw new TypeError("A recognized license identifier is required.");
  const licenseEvidence = boundedString(input.licenseEvidence, 2048, "licenseEvidence");
  const revision = boundedString(input.revision, 160, "revision");
  const contentHash = input.contentHash;
  if (contentHash !== undefined && (typeof contentHash !== "string" || !HASH.test(contentHash))) throw new TypeError("contentHash must be a SHA-256 hex digest.");
  const termsReviewed = input.termsReviewed === true;
  const humanApproved = input.humanApproved === true;
  const contentRequested = input.contentRequested === true;
  const approved = termsReviewed && humanApproved;
  return Object.freeze({
    sourceId:source.id,
    sourceName:source.name,
    kind:source.kind,
    dataClass,
    sourceUrl:parsed.toString(),
    revision,
    licenseId,
    licenseEvidence,
    contentHash:contentHash ?? null,
    attributionRequired:source.attributionRequired === true,
    status:approved ? "approved_for_scoped_review" : "pending_human_review",
    metadataOnly:!contentRequested,
    contentFetchAllowed:approved && contentRequested && source.licenseRequired,
    codeExecutionAllowed:false,
    modelTrainingAllowed:false,
    enabled:false
  });
}

export function createDeveloperKnowledgeRecord(candidate, { title, summary, capturedAt } = {}) {
  if (!candidate || typeof candidate !== "object" || candidate.status !== "approved_for_scoped_review") throw new TypeError("A human-approved candidate is required.");
  if (candidate.codeExecutionAllowed !== false || candidate.modelTrainingAllowed !== false || candidate.enabled !== false) throw new TypeError("Candidate violates safe intake policy.");
  const safeTitle = boundedString(title, 180, "title");
  const safeSummary = boundedString(summary, 1200, "summary");
  const date = new Date(capturedAt);
  if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now() + 300000) throw new TypeError("capturedAt must be a valid non-future timestamp.");
  return Object.freeze({
    title:safeTitle,
    summary:safeSummary,
    provenance:Object.freeze({
      sourceId:candidate.sourceId,
      sourceName:candidate.sourceName,
      sourceUrl:candidate.sourceUrl,
      revision:candidate.revision,
      licenseId:candidate.licenseId,
      licenseEvidence:candidate.licenseEvidence,
      contentHash:candidate.contentHash,
      capturedAt:date.toISOString()
    }),
    reviewState:"review_only",
    executable:false,
    trainingEligible:false
  });
}
