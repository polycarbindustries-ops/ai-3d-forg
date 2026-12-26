import test from "node:test";
import assert from "node:assert/strict";
import { searchPublicSoftwareSignals } from "../../server/agent/publicSoftwareSignals.js";

function response(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function fixtureFetch(options = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const parsed = new URL(String(url));
    calls.push({ url: parsed.href, init });
    if (parsed.hostname === "api.github.com" && parsed.pathname === "/search/repositories") {
      if (options.githubFail) return response({}, 429);
      return response({
        total_count: 1,
        items: [{ full_name: "example/3d-tool", stargazers_count: 1250, forks_count: 100, open_issues_count: 12, updated_at: "2026-01-02T00:00:00Z" }]
      });
    }
    if (parsed.hostname === "api.github.com" && parsed.pathname === "/search/issues") {
      if (options.githubIssuesFail) return response({}, 403);
      return response({ total_count: 18, items: [] });
    }
    if (parsed.hostname === "registry.npmjs.org") {
      if (options.npmFail) return response({}, 503);
      return response({
        total: 1,
        objects: [{
          package: { name: "@example/3d-kit", version: "1.0.0", date: "2026-01-03T00:00:00Z" },
          downloads: { weekly: 1000, monthly: 4000 },
          dependents: 25,
          updated: "2026-01-03T00:00:00Z"
        }]
      });
    }
    if (parsed.hostname === "huggingface.co" && parsed.pathname === "/api/models") {
      if (options.hfFail) return response({}, 503);
      return response([{ modelId: "example/mesh-model", downloads: 5000, likes: 100, lastModified: "2026-01-04T00:00:00Z" }]);
    }
    throw new Error("Unexpected host");
  };
  return { fetchImpl, calls };
}

test("collects public software signals from GitHub, npm and Hugging Face", async () => {
  const { fetchImpl, calls } = fixtureFetch();
  const result = await searchPublicSoftwareSignals("3D model editor", { fetchImpl });
  assert.equal(result.status, "completed");
  assert.equal(calls.length, 4);
  assert.deepEqual(new Set(calls.map(call => new URL(call.url).hostname)), new Set([
    "api.github.com", "registry.npmjs.org", "huggingface.co"
  ]));
  assert.equal(result.sources.length, 3);
  const github = result.sources.find(source => source.sourceName === "GitHub");
  assert.equal(github.records[0].metrics.stars, 1250);
  assert.equal(github.aggregateMetrics.matchingPublicIssueEntries, 18);
  const npm = result.sources.find(source => source.sourceName === "npm Registry");
  assert.equal(npm.records[0].metrics.weeklyDownloads, 1000);
  assert.equal(npm.records[0].title, "@example/3d-kit");
  const hf = result.sources.find(source => source.sourceName === "Hugging Face Hub");
  assert.equal(hf.records[0].metrics.downloads, 5000);
  assert.equal(result.evidenceLevel, "public-platform-metadata");
  assert.ok(result.interpretation.includes("not direct measures"));
});

test("keeps repository results when GitHub issue search is rate limited", async () => {
  const { fetchImpl } = fixtureFetch({ githubIssuesFail: true });
  const result = await searchPublicSoftwareSignals("3D editor", { fetchImpl });
  const github = result.sources.find(source => source.sourceName === "GitHub");
  assert.equal(github.records.length, 1);
  assert.equal(github.partial, true);
  assert.equal(github.aggregateMetrics.matchingPublicIssueEntries, null);
});

test("partial platform outages do not discard other platform results", async () => {
  const { fetchImpl } = fixtureFetch({ npmFail: true });
  const result = await searchPublicSoftwareSignals("3D editor", { fetchImpl });
  assert.equal(result.status, "completed");
  assert.equal(result.sources.length, 2);
  assert.equal(result.sourceChecks.find(item => item.sourceName === "npm Registry").status, "unavailable");
});

test("all platform failures return safe unavailable or rate-limited state", async () => {
  const { fetchImpl } = fixtureFetch({ githubFail: true, npmFail: true, hfFail: true });
  const result = await searchPublicSoftwareSignals("3D editor", { fetchImpl });
  assert.equal(result.status, "rate-limited");
  assert.equal(result.sources.length, 0);
  assert.ok(result.sourceChecks.every(item => ["unavailable", "rate-limited"].includes(item.status)));
});

test("rejects empty or too-short query without network access", async () => {
  let called = false;
  const result = await searchPublicSoftwareSignals(" ", { fetchImpl: async () => { called = true; } });
  assert.equal(called, false);
  assert.equal(result.status, "skipped");
});

test("rejects redirects and oversized responses", async () => {
  let seen;
  const redirect = await searchPublicSoftwareSignals("3D editor", {
    fetchImpl: async (_url, init) => { seen = init; return new Response("redirect", { status: 302 }); }
  });
  assert.equal(seen.redirect, "error");
  assert.equal(redirect.status, "unavailable");

  const oversized = await searchPublicSoftwareSignals("3D editor", {
    fetchImpl: async () => new Response("x".repeat(1024 * 1024 + 1), { status: 200 })
  });
  assert.equal(oversized.status, "unavailable");
});
