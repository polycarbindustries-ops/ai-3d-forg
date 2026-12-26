const REQUEST_TIMEOUT_MS = 10000;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_RESULTS_PER_SOURCE = 3;
const USER_AGENT = "TITAN-BRAIN-V50/1.0 (public research metadata)";

function cleanQuery(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 180);
}

function safeText(value, max = 500) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function safeDoiUrl(doi) {
  const value = String(doi || "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  if (!/10\.\d{4,9}\/[\w.()/:;-]+/i.test(value)) return "";
  return "https://doi.org/" + value.split(/[\s?#]/)[0];
}

function decodeXml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function xmlTag(block, tag) {
  const match = block.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"));
  return match ? decodeXml(match[1].replace(/<[^>]*>/g, " ")).trim() : "";
}

async function fetchBounded(url, fetchImpl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/json, application/atom+xml, application/xml", "User-Agent": USER_AGENT }
    });
    if (!response.ok) throw new Error("source_unavailable");
    const declared = Number(response.headers?.get?.("content-length") || 0);
    if (declared > MAX_RESPONSE_BYTES) throw new Error("source_response_too_large");
    const body = await response.text();
    if (new TextEncoder().encode(body).byteLength > MAX_RESPONSE_BYTES) throw new Error("source_response_too_large");
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

function sourceRecord(sourceName, title, snippet, url, publishedAt = "") {
  if (!title || !url || !url.startsWith("https://")) return null;
  return { sourceName, title: safeText(title, 240), snippet: safeText(snippet, 320), url, publishedAt: safeText(publishedAt, 40) };
}

async function searchCrossref(query, fetchImpl) {
  const url = new URL("https://api.crossref.org/works");
  url.search = new URLSearchParams({ "query.bibliographic": query, rows: String(MAX_RESULTS_PER_SOURCE), select: "DOI,title,author,published,container-title,type" }).toString();
  const data = JSON.parse(await fetchBounded(url.href, fetchImpl));
  const items = Array.isArray(data?.message?.items) ? data.message.items : [];
  return items.map(item => {
    const title = Array.isArray(item.title) ? item.title[0] : item.title;
    const authors = Array.isArray(item.author) ? item.author.slice(0, 3).map(a => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean).join(", ") : "";
    const journal = Array.isArray(item["container-title"]) ? item["container-title"][0] : "";
    const dateParts = item.published?.["date-parts"]?.[0] || [];
    const date = dateParts.length ? dateParts.join("-") : "";
    return sourceRecord("Crossref", title, [authors, journal, date].filter(Boolean).join(" · ") || "Scholarly publication metadata", safeDoiUrl(item.DOI), date);
  }).filter(Boolean);
}

async function searchEuropePmc(query, fetchImpl) {
  const url = new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
  url.search = new URLSearchParams({ query, format: "json", pageSize: String(MAX_RESULTS_PER_SOURCE), resultType: "core" }).toString();
  const data = JSON.parse(await fetchBounded(url.href, fetchImpl));
  const items = Array.isArray(data?.resultList?.result) ? data.resultList.result : [];
  return items.map(item => {
    const url = item.doi ? safeDoiUrl(item.doi) :
      item.pmid ? "https://europepmc.org/article/MED/" + encodeURIComponent(item.pmid) :
      item.pmcid ? "https://europepmc.org/articles/" + encodeURIComponent(item.pmcid) : "";
    return sourceRecord("Europe PMC", item.title, [item.authorString, item.journalTitle, item.firstPublicationDate].filter(Boolean).join(" · ") || "Biomedical literature metadata", url, item.firstPublicationDate || "");
  }).filter(Boolean);
}

async function searchArxiv(query, fetchImpl) {
  const url = new URL("https://export.arxiv.org/api/query");
  url.search = new URLSearchParams({ search_query: "all:" + query, start: "0", max_results: String(MAX_RESULTS_PER_SOURCE), sortBy: "relevance" }).toString();
  const xml = await fetchBounded(url.href, fetchImpl);
  const entries = [...xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)].map(match => match[1]);
  return entries.map(entry => {
    const id = xmlTag(entry, "id");
    const arxivId = id.match(/arxiv\.org\/abs\/([^?#]+)/i)?.[1];
    const title = xmlTag(entry, "title");
    const authors = [...entry.matchAll(/<author(?:\s[^>]*)?>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)]
      .slice(0, 3).map(match => decodeXml(match[1]).trim()).filter(Boolean).join(", ");
    const published = xmlTag(entry, "published").slice(0, 10);
    return sourceRecord("arXiv", title, [authors, published, "Preprint metadata"].filter(Boolean).join(" · "),
      arxivId ? "https://arxiv.org/abs/" + arxivId : "", published);
  }).filter(Boolean);
}

export async function researchObject(prompt, options = {}) {
  const query = cleanQuery(prompt);
  if (!query) return { status: "skipped", query: "", summary: "", sources: [], sourceChecks: [] };
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") return { status: "unavailable", query, summary: "", sources: [], sourceChecks: [], error: "Research is temporarily unavailable." };

  const adapters = [["Crossref", searchCrossref], ["Europe PMC", searchEuropePmc], ["arXiv", searchArxiv]];
  const results = await Promise.allSettled(adapters.map(([, search]) => search(query, fetchImpl)));
  const sources = [];
  const sourceChecks = results.map((result, index) => {
    const sourceName = adapters[index][0];
    if (result.status === "fulfilled") {
      sources.push(...result.value);
      return { sourceName, status: result.value.length ? "completed" : "no-results", resultCount: result.value.length };
    }
    return { sourceName, status: "unavailable", resultCount: 0 };
  });
  const limitedSources = sources.slice(0, adapters.length * MAX_RESULTS_PER_SOURCE);
  const successfulChecks = sourceChecks.filter(check => check.status !== "unavailable").length;
  const summary = limitedSources.length
    ? "Found " + limitedSources.length + " publication records across " + sourceChecks.filter(check => check.resultCount > 0).length + " research sources. These are discovery results and metadata, not a fully verified synthesis of the underlying papers."
    : "No matching publication metadata was found in the available research sources.";

  return {
    status: limitedSources.length ? "completed" : successfulChecks ? "no-results" : "unavailable",
    query, summary, sources: limitedSources, sourceChecks,
    researchedAt: new Date().toISOString(),
    evidenceLevel: "metadata-discovery",
    note: "Source records link to their original publication pages. Full-text rights and claims require separate review."
  };
}

export default researchObject;
