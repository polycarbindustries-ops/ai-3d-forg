import test from "node:test";
import assert from "node:assert/strict";
import { researchObject } from "../../server/agent/researchAgent.js";

function jsonResponse(data) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}

function mockResearchFetch(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    const parsed = new URL(String(url));
    if (parsed.hostname === "api.crossref.org") {
      if (overrides.crossrefError) throw new Error("network detail must not leak");
      return jsonResponse({ message: { items: [{
        DOI: "10.1234/example.1",
        title: ["A research metadata record"],
        author: [{ given: "Ada", family: "Lovelace" }],
        published: { "date-parts": [[2025, 2, 3]] },
        "container-title": ["Journal of Testing"]
      }] } });
    }
    if (parsed.hostname === "www.ebi.ac.uk") {
      if (overrides.europeError) throw new Error("network detail must not leak");
      return jsonResponse({ resultList: { result: [{
        title: "Biomedical metadata record",
        pmid: "12345678",
        authorString: "Example Author",
        journalTitle: "Example Medicine",
        firstPublicationDate: "2024-01-02"
      }] } });
    }
    if (parsed.hostname === "export.arxiv.org") {
      if (overrides.arxivError) throw new Error("network detail must not leak");
      return new Response(`<?xml version="1.0"?><feed>
        <entry><id>https://arxiv.org/abs/2501.01234</id><title>  A preprint metadata record </title>
        <author><name>Research Author</name></author><published>2025-01-03T00:00:00Z</published></entry>
      </feed>`, { status: 200, headers: { "content-type": "application/atom+xml" } });
    }
    throw new Error("Unexpected research host");
  };
  return { fetchImpl, calls };
}

test("searches Crossref, Europe PMC and arXiv in parallel and preserves source attribution", async () => {
  const { fetchImpl, calls } = mockResearchFetch();
  const result = await researchObject("3D mesh reconstruction", { fetchImpl });

  assert.equal(calls.length, 3);
  assert.deepEqual(new Set(calls.map(call => new URL(call.url).hostname)), new Set([
    "api.crossref.org", "www.ebi.ac.uk", "export.arxiv.org"
  ]));
  assert.equal(result.status, "completed");
  assert.equal(result.sources.length, 3);
  assert.deepEqual(new Set(result.sources.map(source => source.sourceName)), new Set([
    "Crossref", "Europe PMC", "arXiv"
  ]));
  assert.ok(result.sources.every(source => source.url.startsWith("https://")));
  assert.ok(result.sources.some(source => source.url === "https://doi.org/10.1234/example.1"));
  assert.ok(result.sources.some(source => source.url === "https://europepmc.org/article/MED/12345678"));
  assert.ok(result.sources.some(source => source.url === "https://arxiv.org/abs/2501.01234"));
  assert.equal(result.evidenceLevel, "metadata-discovery");
  assert.equal(JSON.stringify(result).includes("network detail must not leak"), false);
});

test("partial provider failures do not discard successful research sources", async () => {
  const { fetchImpl } = mockResearchFetch({ europeError: true });
  const result = await researchObject("computer vision", { fetchImpl });
  assert.equal(result.status, "completed");
  assert.equal(result.sources.length, 2);
  assert.equal(result.sourceChecks.find(item => item.sourceName === "Europe PMC").status, "unavailable");
});

test("all provider failures return a safe unavailable state", async () => {
  const { fetchImpl } = mockResearchFetch({ crossrefError: true, europeError: true, arxivError: true });
  const result = await researchObject("unknown topic", { fetchImpl });
  assert.equal(result.status, "unavailable");
  assert.equal(result.sources.length, 0);
  assert.equal(result.error, undefined);
  assert.ok(result.sourceChecks.every(item => item.status === "unavailable"));
});

test("empty research query makes no network request", async () => {
  let called = false;
  const result = await researchObject("   ", { fetchImpl: async () => { called = true; } });
  assert.equal(called, false);
  assert.equal(result.status, "skipped");
});

test("requests reject redirects and oversized response bodies", async () => {
  let optionsSeen;
  const redirectFetch = async (_url, options) => {
    optionsSeen = options;
    return new Response("redirect", { status: 302, headers: { location: "http://127.0.0.1/" } });
  };
  const result = await researchObject("test", { fetchImpl: redirectFetch });
  assert.equal(optionsSeen.redirect, "error");
  assert.equal(result.status, "unavailable");

  const oversizedFetch = async () => new Response("x".repeat(1024 * 1024 + 1), { status: 200 });
  const oversized = await researchObject("test", { fetchImpl: oversizedFetch });
  assert.equal(oversized.status, "unavailable");
});
