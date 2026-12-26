import { searchPublicSoftwareSignals } from "./publicSoftwareSignals.js";

function cleanQuery(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\\u0000-\\u001f\\u007f]/g, " ").replace(/\\s+/g, " ").trim();
}

export async function buildMarketIntelligenceReport(queryInput, { signalSearch = searchPublicSoftwareSignals } = {}) {
  const query = cleanQuery(queryInput);
  if (query.length < 2 || query.length > 100) return { status: "invalid-query", query, error: "Query must be 2–100 characters." };
  const signals = await signalSearch(query);
  const records = signals.sources.flatMap(source => source.records.map(record => ({ ...record, sourceName: source.sourceName })));
  const github = signals.sources.find(source => source.sourceName === "GitHub");
  const issueCount = github?.aggregateMetrics?.matchingPublicIssueEntries ?? null;
  const competitorSignals = records.slice(0, 15).map(record => ({
    name: record.title, source: record.sourceName, url: record.url, metrics: record.metrics,
    confidence: "medium", evidence: "Public platform metadata; platform-native metrics only."
  }));
  const productOpportunities = [];
  if (records.length) productOpportunities.push({
    title: "Validate workflow differentiation",
    rationale: "Public projects and packages exist for this query. Compare onboarding, interoperability, reliability and workflow coverage directly before prioritizing.",
    confidence: "low-to-medium"
  });
  if (issueCount !== null && issueCount > 0) productOpportunities.push({
    title: "Investigate recurring user friction",
    rationale: "GitHub reports matching public issue entries. Counts alone do not reveal issue themes; inspect source projects and their public issue pages manually.",
    confidence: "low"
  });
  if (!productOpportunities.length) productOpportunities.push({
    title: "Gather stronger demand evidence",
    rationale: "Available public metadata is insufficient to identify a defensible product opportunity. Seek permitted surveys, customer interviews or licensed datasets.",
    confidence: "low"
  });
  return {
    status: signals.status, query: signals.query, researchedAt: signals.researchedAt,
    evidenceLevel: signals.evidenceLevel, sourceChecks: signals.sourceChecks,
    competitorSignals,
    demandSignals: {
      githubMatchingPublicIssueEntries: issueCount,
      interpretation: "Discovery-volume indicators only. Downloads, stars, likes and issue counts are not users, revenue, willingness to pay or market share.",
      confidence: issueCount === null ? "low" : "low-to-medium"
    },
    featureGapAnalysis: {
      findings: [],
      note: "No feature gap is asserted from popularity metrics alone. Compare documented features and user-reported needs using separately reviewed public sources.",
      confidence: "low"
    },
    productOpportunities,
    sources: signals.sources,
    limitations: signals.limitations
  };
}
