const REQUEST_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_RECORDS = 5;
const USER_AGENT = "TITAN-BRAIN-V50/1.0 (public software market signals)";

function cleanQuery(value) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function safeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function safeDate(value) {
  const time = Date.parse(value || "");
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

async function fetchJson(url, fetchImpl, headers = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "application/vnd.github+json, application/json",
        "User-Agent": USER_AGENT,
        ...headers
      }
    });
    if (!response.ok) {
      const error = new Error(response.status === 403 || response.status === 429 ? "source_rate_limited" : "source_unavailable");
      error.code = response.status === 403 || response.status === 429 ? "rate_limited" : "unavailable";
      throw error;
    }
    const declared = Number(response.headers?.get?.("content-length") || 0);
    if (declared > MAX_RESPONSE_BYTES) throw new Error("source_response_too_large");
    const body = await response.text();
    if (new TextEncoder().encode(body).byteLength > MAX_RESPONSE_BYTES) throw new Error("source_response_too_large");
    return JSON.parse(body);
  } finally {
    clearTimeout(timeout);
  }
}

async function searchGitHub(query, fetchImpl) {
  const repositoryUrl = new URL("https://api.github.com/search/repositories");
  repositoryUrl.search = new URLSearchParams({ q: query, sort: "stars", order: "desc", per_page: String(MAX_RECORDS) }).toString();
  const issueUrl = new URL("https://api.github.com/search/issues");
  issueUrl.search = new URLSearchParams({ q: query + " is:issue", per_page: "1" }).toString();

  const [repositories, issuesResult] = await Promise.allSettled([
    fetchJson(repositoryUrl.href, fetchImpl, { "X-GitHub-Api-Version": "2022-11-28" }),
    fetchJson(issueUrl.href, fetchImpl, { "X-GitHub-Api-Version": "2022-11-28" })
  ]);
  if (repositories.status !== "fulfilled") throw repositories.reason;

  const items = Array.isArray(repositories.value.items) ? repositories.value.items : [];
  const records = items.map(item => {
    const name = String(item.full_name || "");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(name)) return null;
    return {
      title: name,
      url: "https://github.com/" + name,
      metrics: {
        stars: safeInteger(item.stargazers_count),
        forks: safeInteger(item.forks_count),
        openIssues: safeInteger(item.open_issues_count)
      },
      updatedAt: safeDate(item.updated_at)
    };
  }).filter(Boolean);

  return {
    sourceName: "GitHub",
    records,
    aggregateMetrics: {
      repositoriesFound: safeInteger(repositories.value.total_count),
      matchingPublicIssueEntries: issuesResult.status === "fulfilled"
        ? safeInteger(issuesResult.value.total_count)
        : null
    },
    partial: issuesResult.status !== "fulfilled"
  };
}

async function searchNpm(query, fetchImpl) {
  const url = new URL("https://registry.npmjs.org/-/v1/search");
  url.search = new URLSearchParams({ text: query, size: String(MAX_RECORDS), from: "0" }).toString();
  const data = await fetchJson(url.href, fetchImpl);
  const objects = Array.isArray(data.objects) ? data.objects : [];
  const records = objects.map(item => {
    const pkg = item.package || {};
    const name = String(pkg.name || "");
    if (!name || name.length > 214 || !/^[A-Za-z0-9@/_.-]+$/.test(name)) return null;
    return {
      title: name,
      url: "https://www.npmjs.com/package/" + encodeURIComponent(name).replace(/%2F/gi, "/"),
      metrics: {
        weeklyDownloads: safeInteger(item.downloads?.weekly),
        monthlyDownloads: safeInteger(item.downloads?.monthly),
        dependents: safeInteger(item.dependents)
      },
      updatedAt: safeDate(item.updated || pkg.date)
    };
  }).filter(Boolean);
  return { sourceName: "npm Registry", records, aggregateMetrics: { packagesFound: safeInteger(data.total) } };
}

async function searchHuggingFace(query, fetchImpl) {
  const url = new URL("https://huggingface.co/api/models");
  url.search = new URLSearchParams({ search: query, limit: String(MAX_RECORDS), sort: "downloads", direction: "-1" }).toString();
  const data = await fetchJson(url.href, fetchImpl);
  const items = Array.isArray(data) ? data : [];
  const records = items.map(item => {
    const id = String(item.modelId || item.id || "");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(id)) return null;
    return {
      title: id,
      url: "https://huggingface.co/" + id,
      metrics: {
        downloads: safeInteger(item.downloads),
        likes: safeInteger(item.likes)
      },
      updatedAt: safeDate(item.lastModified)
    };
  }).filter(Boolean);
  return { sourceName: "Hugging Face Hub", records, aggregateMetrics: { modelsFound: records.length } };
}

export async function searchPublicSoftwareSignals(queryInput, options = {}) {
  const query = cleanQuery(queryInput);
  if (query.length < 2) {
    return { status: "skipped", query, sources: [], sourceChecks: [], note: "Enter at least two characters for public software research." };
  }
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return { status: "unavailable", query, sources: [], sourceChecks: [], note: "Public software research is temporarily unavailable." };
  }

  const adapters = [
    ["GitHub", searchGitHub],
    ["npm Registry", searchNpm],
    ["Hugging Face Hub", searchHuggingFace]
  ];
  const results = await Promise.allSettled(adapters.map(([, search]) => search(query, fetchImpl)));
  const sources = [];
  const sourceChecks = results.map((result, index) => {
    const sourceName = adapters[index][0];
    if (result.status === "fulfilled") {
      sources.push(result.value);
      return {
        sourceName,
        status: "completed",
        recordCount: result.value.records.length,
        partial: Boolean(result.value.partial),
        aggregateMetrics: result.value.aggregateMetrics
      };
    }
    return {
      sourceName,
      status: result.reason?.code === "rate_limited" ? "rate-limited" : "unavailable",
      recordCount: 0,
      partial: false
    };
  });

  const successful = sources.length;
  return {
    status: successful ? "completed" : sourceChecks.some(item => item.status === "rate-limited") ? "rate-limited" : "unavailable",
    query,
    sources,
    sourceChecks,
    researchedAt: new Date().toISOString(),
    evidenceLevel: "public-platform-metadata",
    interpretation: "Stars, downloads, likes, dependents and issue volume are platform-specific signals. They are not direct measures of revenue, active users, customer satisfaction or market share, and should not be compared as if they were the same metric.",
    limitations: [
      "Public marketplace reviews and private analytics are not collected.",
      "Play Store and other app-store listings are not included without an authorized official data interface.",
      "Public issue counts are volume signals only; issue text and personal author details are not collected."
    ]
  };
}

export default searchPublicSoftwareSignals;
