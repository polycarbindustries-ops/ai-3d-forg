
const WIKIPEDIA_API =
  "https://en.wikipedia.org/w/api.php";

const REQUEST_TIMEOUT_MS = 10000;
const MAX_RESULTS = 5;
const MAX_EXTRACT_LENGTH = 1200;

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
        "User-Agent": "AI-3D-FORGE/2.2"
      }
    });

    if (!response.ok) {
      throw new Error(
        `Research source returned ${response.status}`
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
      generator: "search",
      gsrsearch: query,
      gsrnamespace: "0",
      gsrlimit: String(MAX_RESULTS),
      prop: "extracts|info",
      exintro: "1",
      explaintext: "1",
      exchars: String(MAX_EXTRACT_LENGTH),
      inprop: "url",
      format: "json",
      origin: "*"
    }).toString();

    const searchData = await fetchWithTimeout(
      searchUrl.toString()
    );

    const pages = Object.values(
      searchData?.query?.pages || {}
    ).sort((a, b) => (a.index || 0) - (b.index || 0));

    const sources = pages.map((page) => {
      const extract = String(page.extract || "")
        .trim();

      return {
        title: page.title || "Untitled source",
        snippet: extract.slice(0, MAX_EXTRACT_LENGTH),
        extract,
        url:
          page.fullurl ||
          "https://en.wikipedia.org/wiki/" +
            encodeURIComponent(
              String(page.title || "").replace(/ /g, "_")
            )
      };
    });

    const summary = sources.length > 0
      ? sources
          .map((source) =>
            `${source.title}: ${source.extract || "No detailed summary available."}`
          )
          .join("\n\n")
      : "No relevant research results found.";

    return {
      status: sources.length > 0
        ? "completed"
        : "no-results",
      query,
      summary,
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
