import { titanApi } from "./apiClient.js";

const input = document.getElementById("marketIntelligenceQuery");
const button = document.getElementById("marketIntelligenceSearchBtn");
const status = document.getElementById("marketIntelligenceStatus");
const report = document.getElementById("marketIntelligenceReport");

function setStatus(message, error = false) {
  status.textContent = message;
  status.dataset.state = error ? "error" : "normal";
}

function addText(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = String(value ?? "");
  parent.append(node);
  return node;
}

function addSection(parent, title, entries) {
  const section = document.createElement("section");
  addText(section, "h4", title);
  if (!entries.length) addText(section, "p", "No sufficiently supported findings yet.");
  for (const item of entries) {
    const article = document.createElement("article");
    addText(article, "strong", item.name || item.title || "Finding");
    addText(article, "p", item.rationale || item.evidence || item.interpretation || "Public metadata signal.");
    if (item.metrics) addText(article, "p", JSON.stringify(item.metrics));
    if (item.confidence) addText(article, "p", "Confidence: " + item.confidence);
    if (item.url) {
      try {
        const url = new URL(item.url);
        if (url.protocol === "https:" && ["github.com", "npmjs.com", "huggingface.co"].some(host => url.hostname === host || url.hostname.endsWith("." + host))) {
          const link = document.createElement("a");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "Open original source";
          article.append(link);
        }
      } catch { /* Invalid source URLs are not linked. */ }
    }
    section.append(article);
  }
  parent.append(section);
}

function renderResult(data) {
  report.replaceChildren();
  addText(report, "h4", "Research report: " + data.query);
  addText(report, "p", "Status: " + data.status + " · Evidence: " + data.evidenceLevel);
  addSection(report, "Competitor / ecosystem signals", data.competitorSignals || []);
  addSection(report, "Demand signals", [{
    interpretation: data.demandSignals?.interpretation || "No demand evidence.",
    confidence: data.demandSignals?.confidence || "low"
  }]);
  addSection(report, "Feature-gap analysis", [{
    rationale: data.featureGapAnalysis?.note || "No verified feature-gap findings.",
    confidence: data.featureGapAnalysis?.confidence || "low"
  }]);
  addSection(report, "Product opportunities to validate", data.productOpportunities || []);
  addSection(report, "Sources checked", (data.sourceChecks || []).map(item => ({
    name: item.sourceName + " — " + item.status,
    evidence: item.recordCount + " records" + (item.partial ? " (partial)" : ""),
    confidence: "source status"
  })));
  addText(report, "p", "Caution: stars, downloads, likes and issue counts are not revenue, active users, satisfaction or market share. Feature gaps and opportunities require direct source review and customer validation.");
}

button?.addEventListener("click", async () => {
  const query = input?.value?.trim() || "";
  if (query.length < 2 || query.length > 100) {
    setStatus("Enter a query containing 2–100 characters.", true);
    return;
  }
  button.disabled = true;
  setStatus("Checking owner permission and researching public sources…");
  try {
    const response = await titanApi.request("/api/market-intelligence/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.error || "Market research request failed (" + response.status + ").");
    renderResult(data);
    setStatus("Research complete. Review the original sources before making product decisions.");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
});
