const SOURCE_FAMILIES = [
  { id: "scholarly-metadata", label: "Scholarly publication metadata", category: "research", examples: ["Crossref", "OpenAlex", "Semantic Scholar"], access: "public-api", review: "per-provider-terms" },
  { id: "preprint-repositories", label: "Preprint repositories", category: "research", examples: ["arXiv"], access: "public-api-or-feed", review: "per-record-and-provider-terms" },
  { id: "open-access-fulltext", label: "Open-access research full text", category: "research", examples: ["PubMed Central", "PLOS"], access: "public-api-or-open-corpus", review: "per-article-license" },
  { id: "government-open-data", label: "Government open-data portals", category: "public-data", examples: ["data.gov.in", "national statistical agencies"], access: "official-api-or-download", review: "per-dataset-license-and-terms" },
  { id: "international-open-data", label: "International organization datasets", category: "public-data", examples: ["World Bank Open Data", "UN data portals"], access: "official-api-or-download", review: "per-dataset-license-and-terms" },
  { id: "standards-documentation", label: "Standards and technical specifications", category: "technical", examples: ["W3C", "IETF", "ECMA"], access: "official-public-documentation", review: "per-document-copyright-and-terms" },
  { id: "official-product-docs", label: "Official software and product documentation", category: "technical", examples: ["official vendor documentation"], access: "public-documentation", review: "provider-terms-required" },
  { id: "public-app-listings", label: "Public app and game listings", category: "market", examples: ["public marketplace listings"], access: "official-api-or-permitted-public-page", review: "platform-terms-required" },
  { id: "public-user-feedback", label: "Public reviews and feedback", category: "market", examples: ["public marketplace reviews", "public issue trackers"], access: "official-api-or-permitted-public-page", review: "platform-terms-and-personal-data-check" },
  { id: "public-code-metadata", label: "Public software repository metadata", category: "technical", examples: ["public repository APIs", "package registries"], access: "official-public-api", review: "provider-terms-and-rate-limits" },
  { id: "patent-and-ip-records", label: "Public patent and intellectual-property records", category: "innovation", examples: ["official patent office portals"], access: "official-api-or-public-search", review: "per-portal-terms-and-data-rights" },
  { id: "public-news-and-reports", label: "Public news, reports and institutional publications", category: "current-affairs", examples: ["official press releases", "institutional reports"], access: "licensed-feed-or-permitted-public-page", review: "copyright-and-redistribution-review" }
];

const FORBIDDEN_COLLECTIONS = Object.freeze([
  "private accounts", "private messages", "personal profiles", "paywalled content",
  "login-only content", "circumvention", "unapproved bulk scraping"
]);

export function listResearchSourceFamilies() {
  return SOURCE_FAMILIES.map(item => Object.freeze({
    ...item,
    examples: Object.freeze([...item.examples]),
    state: "candidate",
    enabled: false,
    requiresHumanReview: true,
    licenseVerified: false,
    termsVerified: false,
    trainingEligible: false
  }));
}

export function getResearchSourcePolicy() {
  return Object.freeze({
    sourceFamilies: listResearchSourceFamilies(),
    forbiddenCollections: FORBIDDEN_COLLECTIONS,
    automaticActivation: false,
    automaticTraining: false,
    requireProvenance: true,
    requireFreshnessChecks: true,
    requirePerSourceTermsReview: true,
    requirePurposeSpecificConsentForUserAuthorizedData: true
  });
}
