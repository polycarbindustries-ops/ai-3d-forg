
const WIKIPEDIA_API =
  "https://en.wikipedia.org/w/api.php";

const REQUEST_TIMEOUT_MS = 10000;
const MAX_RESULTS = 5;

function cleanQuery(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "AI-3D-FORGE/1.0"
      }
    });

    if (!response.ok) {
      throw new Error(
        `Wikipedia API returned ${response.status}`
      );
    }

    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function researchObject(prompt) {
  const query = cleanQuery(prompt);

  if (!query) {
    return {
      status: "skipped",
      query: "",
      summary: "",
      sources: [],
      error: "Research query is empty."
    };
  }

  try {
    const searchUrl = new URL(WIKIPEDIA_API);

    searchUrl.search = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: query,
      srlimit: String(MAX_RESULTS),
      format: "json",
      origin: "*"
    }).toString();

    const searchData = await fetchWithTimeout(
      searchUrl.toString()
    );

    const results =
      searchData?.query?.search || [];

    const sources = results.map((item) => ({
      title: item.title,
      snippet: String(item.snippet || "")
        .replace(/<[^>]*>/g, ""),
      url:
        "https://en.wikipedia.org/wiki/" +
        encodeURIComponent(
          item.title.replace(/ /g, "_")
        )
    }));

    return {
      status: sources.length > 0
        ? "completed"
        : "no-results",
      query,
      summary: sources.length > 0
        ? sources
            .map((item) => item.snippet)
            .join(" ")
        : "No relevant Wikipedia results found.",
      sources,
      provider: "Wikipedia",
      researchedAt: new Date().toISOString()
    };
  } catch (error) {
    return {
      status: "unavailable",
      query,
      summary: "",
      sources: [],
      error:
        error.name === "AbortError"
          ? "Research request timed out."
          : error.message
    };
  }
}

export default researchObject;
