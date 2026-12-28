const REQUEST_TIMEOUT_MS = 7000;
const MAX_QUERY = 180;
const MAX_RESULTS_PER_SOURCE = 4;
const MAX_RESPONSE_CHARS = 350000;

function cleanQuery(value) {
  return String(value || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_QUERY);
}
async function readBoundedText(response, source) {
  const length = Number(response.headers?.get?.("content-length") || 0);
  if (length > MAX_RESPONSE_CHARS) throw new Error(source + " response exceeded the size limit");
  if (!response.body?.getReader) {
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error(source + " response exceeded the size limit");
    return raw;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_CHARS) { await reader.cancel(); throw new Error(source + " response exceeded the size limit"); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock?.(); }
  return Buffer.concat(chunks).toString("utf8");
}
async function fetchJson(url, source, fetcher) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetcher(url, {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "TITAN-BRAIN-V50/1.0 (public research)" }
    });
    if (!response.ok) throw new Error(`${source} returned HTTP ${response.status}`);
    const raw = await readBoundedText(response, source);
    return JSON.parse(raw);
  } finally { clearTimeout(timer); }
}
export async function runLiveResearch(input, fetcher = fetch) {
  const query = cleanQuery(input?.query);
  if (!query) throw Object.assign(new Error("Enter a research question."), { status: 400, code: "INVALID_RESEARCH_QUERY" });
  const encoded = encodeURIComponent(query);
  const sources = [];
  const statuses = [];
  const tasks = [
    ["DuckDuckGo", `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`, data => {
      const items = [];
      if (data.AbstractText) items.push({ title: data.Heading || "DuckDuckGo instant answer", snippet: data.AbstractText, url: data.AbstractURL || "https://duckduckgo.com/" });
      for (const item of (data.RelatedTopics || []).flatMap(x => x.Topics || [x]).slice(0, MAX_RESULTS_PER_SOURCE)) {
        if (item.Text && item.FirstURL) items.push({ title: item.Text.slice(0, 160), snippet: item.Text, url: item.FirstURL });
      }
      return items;
    }],
    ["Wikipedia", `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encoded}&gsrnamespace=0&gsrlimit=${MAX_RESULTS_PER_SOURCE}&prop=extracts%7Cinfo&exintro=1&explaintext=1&exchars=900&inprop=url&format=json&origin=*`, data =>
      Object.values(data?.query?.pages || {}).sort((a,b)=>(a.index||0)-(b.index||0)).slice(0,MAX_RESULTS_PER_SOURCE).map(p=>({title:p.title,snippet:String(p.extract||"").slice(0,900),url:p.fullurl||"https://en.wikipedia.org/wiki/"+encodeURIComponent(String(p.title||"").replace(/ /g,"_"))}))
    ],
    ["GitHub Public API", `https://api.github.com/search/repositories?q=${encoded}&sort=stars&order=desc&per_page=${MAX_RESULTS_PER_SOURCE}`, data =>
      (data.items || []).slice(0,MAX_RESULTS_PER_SOURCE).map(p=>({title:p.full_name,snippet:String(p.description||"Public GitHub repository").slice(0,500),url:p.html_url,stars:p.stargazers_count}))
    ]
  ];
  for (const [name, url, mapResults] of tasks) {
    try {
      const data = await fetchJson(url, name, fetcher);
      const results = mapResults(data).filter(item => typeof item.url === "string" && item.url.startsWith("https://")).slice(0,MAX_RESULTS_PER_SOURCE);
      sources.push(...results.map(item=>({...item,source:name})));
      statuses.push({source:name,status:results.length?"ok":"no-results",count:results.length});
    } catch (error) {
      statuses.push({source:name,status:"unavailable",message:error.name==="AbortError"?"Request timed out.":error.message});
    }
  }
  const unique = [...new Map(sources.map(s=>[s.url,s])).values()].slice(0,10);
  return {
    success: true, mode: "live-public-research", query,
    summary: unique.length ? unique.map((s,i)=>`${i+1}. ${s.title}: ${s.snippet}`).join("\n\n") : "No public results were returned by the configured sources.",
    sources: unique, sourceStatuses: statuses,
    limits: { maxQueryCharacters: MAX_QUERY, maxResults: 10, requestTimeoutMs: REQUEST_TIMEOUT_MS, externalHosts: ["api.duckduckgo.com","en.wikipedia.org","api.github.com"] },
    disclaimer: "Source excerpts are unverified public data. Review source links and dates before relying on claims.",
    researchedAt: new Date().toISOString()
  };
}
