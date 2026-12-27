import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const results = [];
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

async function collectJavaScript(directory, files = []) {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch { return files; }
  for (const entry of entries) {
    if (["node_modules", ".git", "dist", "android", "coverage"].includes(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) await collectJavaScript(full, files);
    else if (/\.(js|mjs|cjs)$/.test(entry.name)) files.push(full);
  }
  return files;
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const port = probe.address().port;
      probe.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, child) {
  const deadline = Date.now() + 20000;
  let lastError;
  while (Date.now() < deadline && child.exitCode === null) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return response;
      lastError = new Error(`health returned HTTP ${response.status}`);
    } catch (error) { lastError = error; }
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  throw lastError || new Error("Server did not start within 20 seconds.");
}

async function main() {
  const jsFiles = await collectJavaScript(root);
  let syntaxFailures = [];
  for (const file of jsFiles) {
    const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (check.status !== 0) syntaxFailures.push({ file, error: (check.stderr || check.stdout).trim() });
  }
  record("JavaScript syntax scan", syntaxFailures.length === 0,
    `${jsFiles.length} files scanned${syntaxFailures.length ? "; " + JSON.stringify(syntaxFailures.slice(0, 3)) : ""}`);

  const requiredFiles = [
    "index.html",
    "www/js/prototype/prototypeShell.js",
    "www/js/agent.js"
  ];
  const frontend = {};
  for (const file of requiredFiles) {
    try { frontend[file] = await readFile(path.join(root, file), "utf8"); }
    catch { frontend[file] = ""; }
  }
  const chatVisibleSource =
    frontend["index.html"].length > 0 &&
    frontend["www/js/prototype/prototypeShell.js"].includes("AI Chat") &&
    frontend["www/js/prototype/prototypeShell.js"].includes("titan-chat");
  record("Frontend entry and AI Chat source", chatVisibleSource,
    "index.html, prototypeShell.js and agent.js located; chat UI markers checked");

  const chatUi = frontend["www/js/prototype/prototypeShell.js"];
  record("Chat uses owner-authenticated API helper and advisory UI",
    chatUi.includes('apiFetch(apiBase+"/api/chat"') &&
    chatUi.includes("renderAdvisories") &&
    !chatUi.includes("Gemini connected through secure backend"),
    "chat requests use apiFetch; provider messages render as review-only advisories");

  const agentUi = frontend["www/js/agent.js"];
  record("Research report renderer", agentUi.length > 0 && agentUi.includes("renderResearchReport"),
    "agent.js contains renderResearchReport");

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const accessHeaders = { "content-type": "application/json", authorization: "Bearer ci-test-owner-access-code-123" };
  const child = spawn(process.execPath, ["server/server.js"], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      FRONTEND_ORIGIN: "http://localhost",
      TITAN_AI_CALLS_ENABLED: "true",
      HF_TOKEN: "ci-placeholder-token",
      HF_FREE_QUOTA_VERIFIED: "true",
      HF_FREE_QUOTA_REMAINING: "99",
      TITAN_ACCESS_CODE: "ci-test-owner-access-code-123"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let serverLogs = "";
  child.stdout.on("data", chunk => { serverLogs += chunk.toString(); });
  child.stderr.on("data", chunk => { serverLogs += chunk.toString(); });

  try {
    const health = await waitForHealth(baseUrl, child);
    const healthBody = await health.json();
    record("Backend /health HTTP 200", health.status === 200 && healthBody.success === true,
      healthBody.status || "health endpoint responded");

    const providersResponse = await fetch(`${baseUrl}/api/providers`);
    const providersBody = await providersResponse.json();
    const allDisabled = Array.isArray(providersBody.providers) &&
      providersBody.providers.every(provider => provider.enabled === false);
    record("Provider zero-spend lock", providersResponse.status === 200 && allDisabled,
      "provider live calls must remain disabled in CI");
    record("Hugging Face quota lock", providersResponse.status === 200 &&
      providersBody.huggingFace3DQuota?.enabled === false &&
      providersBody.huggingFace3DQuota?.mode === "locked-independent-verification-required",
      "configured HF token without verified free quota must remain blocked");

    const invalidStyle = await fetch(`${baseUrl}/api/agent/plan`, {
      method: "POST",
      headers: accessHeaders,
      body: JSON.stringify({ inputType: "image", outputStyle: "invalid", prompt: "test" })
    });
    record("Agent plan invalid output style HTTP 400", invalidStyle.status === 400,
      `received HTTP ${invalidStyle.status}`);

    const invalidPrompt = await fetch(`${baseUrl}/api/agent/plan`, {
      method: "POST",
      headers: accessHeaders,
      body: JSON.stringify({ inputType: "image", outputStyle: "standard", prompt: "   " })
    });
    record("Agent plan blank prompt HTTP 400", invalidPrompt.status === 400,
      `received HTTP ${invalidPrompt.status}`);

    const hfLocked = await fetch(`${baseUrl}/api/image-to-3d`, {
      method: "POST",
      headers: accessHeaders,
      body: JSON.stringify({ image: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nXcAAAAASUVORK5CYII=" })
    });
    const hfBody = await hfLocked.json();
    record("Hugging Face generation blocked without verified free quota",
      hfLocked.status === 503 && hfBody.code === "HF_FREE_QUOTA_LOCKED",
      `received HTTP ${hfLocked.status}; no upstream provider call allowed`);

    const malformed = await fetch(`${baseUrl}/api/agent/plan`, {
      method: "POST",
      headers: accessHeaders,
      body: "{bad-json"
    });
    record("Malformed JSON HTTP 400", malformed.status === 400,
      `received HTTP ${malformed.status}`);

    const unknown = await fetch(`${baseUrl}/api/runner-smoke-route-that-does-not-exist`);
    record("Unknown route HTTP 404", unknown.status === 404,
      `received HTTP ${unknown.status}`);

    const hfClaimAttempt = await fetch(`${baseUrl}/api/image-to-3d`, {
      method: "POST",
      headers: accessHeaders,
      body: JSON.stringify({ image: "data:image/png;base64,aGVsbG8=" })
    });
    const hfClaimBody = await hfClaimAttempt.json();
    record("HF env quota claims cannot enable provider calls",
      hfClaimAttempt.status === 503 && hfClaimBody.code === "HF_FREE_QUOTA_LOCKED" &&
      hfClaimBody.advisory?.decision === "advisory-only",
      `HTTP ${hfClaimAttempt.status}; declared 99 calls remain locked`);

    const advisoryChat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: accessHeaders,
      body: JSON.stringify({ messages: [{ role: "user", content: "CI provider advisory test" }] })
    });
    const advisoryChatBody = await advisoryChat.json();
    record("Chat provider response is structured advisory-only",
      advisoryChat.status === 503 &&
      advisoryChatBody.decisionPolicy === "advisory-only" &&
      advisoryChatBody.applied === false &&
      advisoryChatBody.advisory?.decision === "advisory-only",
      `HTTP ${advisoryChat.status}; no live provider execution`);

    const advisoryRead = await fetch(`${baseUrl}/api/advisories`, { headers: accessHeaders });
    const advisoryReadBody = await advisoryRead.json();
    record("Advisory endpoint is non-blocking and read-only", advisoryRead.status === 200 &&
      advisoryReadBody.decisionPolicy === "advisory-only" && advisoryReadBody.autoApply === false,
      `HTTP ${advisoryRead.status}; advisory-only policy`);

    const advisoryWrite = await fetch(`${baseUrl}/api/advisories`, {
      method: "POST",
      headers: accessHeaders,
      body: JSON.stringify({
        source: "gemini",
        severity: "warning",
        code: "CI_ADVISORY_TEST",
        title: "CI advisory",
        message: "This is a test suggestion.",
        suggestion: "Review manually; never apply automatically."
      })
    });
    const advisoryWriteBody = await advisoryWrite.json();
    record("External provider suggestions are stored as unapplied advisories",
      advisoryWrite.status === 201 && advisoryWriteBody.applied === false &&
      advisoryWriteBody.decision === "advisory-only",
      `HTTP ${advisoryWrite.status}`);

    const configResponse = await fetch(`${baseUrl}/api/config`);
    const configBody = await configResponse.json();
    const leaked = JSON.stringify(configBody).includes("test-secret");
    const policyOk = configBody.decisionPolicy === "advisory-only" && configBody.autoApply === false;
    record("Safe configuration diagnostics", [200, 503].includes(configResponse.status) && !leaked && policyOk,
      `HTTP ${configResponse.status}; no test secret leaked; advisory-only`);
    const unauthenticated = await fetch(`${baseUrl}/api/agent/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputType: "image", outputStyle: "standard", prompt: "auth test" })
    });
    const unauthenticatedBody = await unauthenticated.json();
    record("AI routes reject missing owner access code",
      unauthenticated.status === 401 && unauthenticatedBody.code === "UNAUTHORIZED",
      `received HTTP ${unauthenticated.status}`);

    const stopUnauthenticated = await fetch(`${baseUrl}/api/stop`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ stopped: false })
    });
    record("Emergency Stop control requires owner authentication", stopUnauthenticated.status === 401,
      `received HTTP ${stopUnauthenticated.status}`);

    const protectedRoutes = ["/api/agent/plan", "/api/agent/generate", "/api/image-to-3d",
      "/api/image-to-3d-textured", "/api/chat", "/api/generate", "/api/advisories"];
    const routeChecks = await Promise.all(protectedRoutes.map(async route => {
      const response = await fetch(`${baseUrl}${route}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      });
      return [401, 429].includes(response.status);
    }));
    record("Every AI POST route requires owner access",
      routeChecks.every(Boolean), `${routeChecks.filter(Boolean).length}/${protectedRoutes.length} protected routes reject anonymous requests (401/429)`);

    const privateAdvisoryRead = await fetch(`${baseUrl}/api/advisories`);
    record("Advisory history rejects anonymous reads", [401, 429].includes(privateAdvisoryRead.status),
      `received HTTP ${privateAdvisoryRead.status}`);

  } catch (error) {
    record("Backend HTTP smoke suite", false, error.message);
    console.error(serverLogs.slice(-4000));
  } finally {
    child.kill("SIGTERM");
    await new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", resolve);
      setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 3000).unref();
    });
  }

  console.log("\nTITAN VERIFICATION REPORT");
  console.log(`Passed: ${results.filter(item => item.ok).length}/${results.length}`);
  console.log(`Failed: ${results.filter(item => !item.ok).length}/${results.length}`);
  if (results.some(item => !item.ok)) process.exitCode = 1;
}

main().catch(error => {
  console.error("Verification runner crashed:", error);
  process.exitCode = 1;
});
