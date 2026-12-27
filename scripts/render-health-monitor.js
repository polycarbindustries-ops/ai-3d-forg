import process from "node:process";
import { appendFile } from "node:fs/promises";

const DEFAULT_RENDER_URL = "https://ai-3d-forg.onrender.com";
const DEFAULT_PAGES_URL = "https://polycarbindustries-ops.github.io/ai-3d-forg/";
const DEFAULT_ORIGIN = "https://polycarbindustries-ops.github.io";

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function request(fetchImpl, url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response) {
  try { return await response.json(); } catch { return {}; }
}

export async function checkRenderOnce({
  renderBaseUrl = DEFAULT_RENDER_URL,
  pagesUrl = DEFAULT_PAGES_URL,
  frontendOrigin = DEFAULT_ORIGIN,
  fetchImpl = fetch,
  timeoutMs = 10000
} = {}) {
  const base = renderBaseUrl.replace(/\/+$/, "");
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail: String(detail || "") });

  try {
    const healthResponse = await request(fetchImpl, `${base}/health`, {
      headers: { Accept: "application/json", Origin: frontendOrigin }
    }, timeoutMs);
    const health = await readJson(healthResponse);
    check("Render /health", healthResponse.ok && health.success === true && health.status === "running",
      `HTTP ${healthResponse.status}; ${health.status || health.error || "no status"}`);
  } catch (error) {
    check("Render /health", false, error.name === "AbortError" ? "request timed out" : error.message);
  }

  try {
    const apiHealthResponse = await request(fetchImpl, `${base}/api/health`, {
      headers: { Accept: "application/json", Origin: frontendOrigin }
    }, timeoutMs);
    const apiHealth = await readJson(apiHealthResponse);
    check("Render /api/health", apiHealthResponse.ok && apiHealth.success === true,
      `HTTP ${apiHealthResponse.status}`);
  } catch (error) {
    check("Render /api/health", false, error.name === "AbortError" ? "request timed out" : error.message);
  }

  try {
    const providersResponse = await request(fetchImpl, `${base}/api/providers`, {
      headers: { Accept: "application/json", Origin: frontendOrigin }
    }, timeoutMs);
    const providers = await readJson(providersResponse);
    check("Provider diagnostics endpoint", providersResponse.ok &&
      providers.decisionPolicy === "advisory-only" && providers.autoApply === false,
      `HTTP ${providersResponse.status}; advisory-only=${providers.decisionPolicy === "advisory-only"}`);
  } catch (error) {
    check("Provider diagnostics endpoint", false, error.name === "AbortError" ? "request timed out" : error.message);
  }

  try {
    const configResponse = await request(fetchImpl, `${base}/api/config`, {
      headers: { Accept: "application/json", Origin: frontendOrigin }
    }, timeoutMs);
    const config = await readJson(configResponse);
    const responds = configResponse.status === 200 || configResponse.status === 503;
    const policyOk = config.decisionPolicy === "advisory-only" && config.autoApply === false;
    check("Safe config diagnostics", responds && policyOk,
      `HTTP ${configResponse.status}; configuration warnings=${Array.isArray(config.errors) ? config.errors.length : "unknown"}`);
  } catch (error) {
    check("Safe config diagnostics", false, error.name === "AbortError" ? "request timed out" : error.message);
  }

  try {
    // No credential is sent. A 401 proves TITAN_ACCESS_CODE is configured
    // and meets the minimum length; 503 means owner setup is still required.
    // Authentication rejects this request before any route/provider work.
    const ownerGateResponse = await request(fetchImpl, `${base}/api/advisories`, {
      headers: { Accept: "application/json", Origin: frontendOrigin }
    }, timeoutMs);
    const ownerGate = await readJson(ownerGateResponse);
    check("Owner access-code configuration", ownerGateResponse.status === 401 &&
      ownerGate.code === "UNAUTHORIZED",
      `HTTP ${ownerGateResponse.status}; ${ownerGate.code || ownerGate.error || "unexpected response"}`);
  } catch (error) {
    check("Owner access-code configuration", false,
      error.name === "AbortError" ? "request timed out" : error.message);
  }
  for (const route of [
    {
      name: "AI Agent plan owner gate",
      path: "/api/agent/plan",
      body: { inputType: "text", outputStyle: "standard", prompt: "read-only health probe" }
    },
    {
      name: "AI Chat owner gate",
      path: "/api/chat",
      body: { messages: [{ role: "user", content: "read-only health probe" }] }
    }
  ]) {
    try {
      // Empty Authorization is intentional: the gate must reject before parsing,
      // planning, or invoking any provider. No credentials or paid calls are used.
      const response = await request(fetchImpl, `${base}${route.path}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Origin: frontendOrigin
        },
        body: JSON.stringify(route.body)
      }, timeoutMs);
      const payload = await readJson(response);
      const deniedByGate =
        (response.status === 401 && payload.code === "UNAUTHORIZED") ||
        (response.status === 503 && payload.code === "ACCESS_CODE_NOT_CONFIGURED");
      check(route.name, deniedByGate,
        `HTTP ${response.status}; ${payload.code || payload.error || "unexpected response"}`);
    } catch (error) {
      check(route.name, false,
        error.name === "AbortError" ? "request timed out" : error.message);
    }
  }

  try {
    const preflight = await request(fetchImpl, `${base}/api/chat`, {
      method: "OPTIONS",
      headers: {
        Origin: frontendOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,authorization"
      }
    }, timeoutMs);
    const allowedOrigin = preflight.headers.get("access-control-allow-origin");
    const allowedHeaders = (preflight.headers.get("access-control-allow-headers") || "").toLowerCase();
    check("GitHub Pages → Render CORS", preflight.status === 204 &&
      allowedOrigin === frontendOrigin &&
      allowedHeaders.includes("authorization") &&
      allowedHeaders.includes("content-type"),
      `HTTP ${preflight.status}; origin=${allowedOrigin || "missing"}; auth-header=${allowedHeaders.includes("authorization")}`);
  } catch (error) {
    check("GitHub Pages → Render CORS", false, error.name === "AbortError" ? "request timed out" : error.message);
  }

  try {
    const pagesResponse = await request(fetchImpl, pagesUrl, {
      headers: { Accept: "text/html" }
    }, timeoutMs);
    const html = await pagesResponse.text();
    check("GitHub Pages frontend", pagesResponse.ok &&
      pagesResponse.headers.get("content-type")?.includes("text/html") &&
      html.includes("TITAN BRAIN V50"),
      `HTTP ${pagesResponse.status}; TITAN shell marker=${html.includes("TITAN BRAIN V50")}`);
  } catch (error) {
    check("GitHub Pages frontend", false, error.name === "AbortError" ? "request timed out" : error.message);
  }

  const ready = checks.every(item => item.ok);
  return {
    status: ready ? "verified" : "pending",
    ready,
    checks,
    checkedAt: new Date().toISOString(),
    renderBaseUrl: base,
    pagesUrl
  };
}

export async function runRenderMonitor({
  renderBaseUrl = DEFAULT_RENDER_URL,
  pagesUrl = DEFAULT_PAGES_URL,
  frontendOrigin = DEFAULT_ORIGIN,
  fetchImpl = fetch,
  attempts = 4,
  delayMs = 5000,
  timeoutMs = 10000,
  onAttempt = () => {},
  wait = delay
} = {}) {
  let latest;
  const safeAttempts = Math.max(1, Math.min(8, Number(attempts) || 4));
  for (let attempt = 1; attempt <= safeAttempts; attempt += 1) {
    latest = await checkRenderOnce({ renderBaseUrl, pagesUrl, frontendOrigin, fetchImpl, timeoutMs });
    onAttempt({ attempt, maxAttempts: safeAttempts, result: latest });
    if (latest.ready) return { ...latest, attemptsUsed: attempt };
    if (attempt < safeAttempts) await wait(delayMs);
  }
  return { ...latest, attemptsUsed: safeAttempts, status: "pending" };
}

export function formatMonitorSummary(result) {
  const lines = [
    "## Render non-blocking health monitor",
    "",
    `- **Status:** ${result.status === "verified" ? "Verified" : "Pending / Retrying"}`,
    `- **Checked:** ${result.checkedAt}`,
    `- **Attempts:** ${result.attemptsUsed}`,
    `- **Render:** ${result.renderBaseUrl}`,
    `- **GitHub Pages:** ${result.pagesUrl}`,
    "",
    "| Check | Result | Detail |",
    "|---|---|---|",
    ...result.checks.map(item => `| ${item.name} | ${item.ok ? "PASS" : "PENDING"} | ${item.detail.replaceAll("|", "/")} |`),
    "",
    result.ready
      ? "Backend, owner access-code gate, agent/chat route guards, advisory diagnostics, CORS and frontend checks responded successfully. No provider generation API was called."
      : "Render, owner access-code configuration, or one of the cross-origin checks is not ready yet. This monitor records Pending / Retrying and exits successfully so frontend, unit, build and Android jobs are not blocked. The scheduled monitor will retry. No provider generation API was called."
  ];
  return lines.join("\n") + "\n";
}

async function main() {
  const result = await runRenderMonitor({
    renderBaseUrl: process.env.TITAN_RENDER_BASE_URL || DEFAULT_RENDER_URL,
    pagesUrl: process.env.TITAN_PAGES_URL || DEFAULT_PAGES_URL,
    frontendOrigin: process.env.TITAN_FRONTEND_ORIGIN || DEFAULT_ORIGIN,
    attempts: process.env.TITAN_RENDER_RETRY_ATTEMPTS || 4,
    delayMs: process.env.TITAN_RENDER_RETRY_DELAY_MS || 5000
  });
  for (const item of result.checks) {
    console.log(`${item.ok ? "PASS" : "PENDING"} ${item.name}: ${item.detail}`);
  }
  const summary = formatMonitorSummary(result);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
  }
  if (!result.ready) {
    console.log("::warning::Render health is Pending / Retrying. Independent frontend and build jobs may continue.");
  }
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  main().catch(error => {
    console.error("Render monitor internal error:", error);
    process.exitCode = 1;
  });
}
