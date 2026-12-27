import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";

const API = process.env.GITHUB_API_URL || "https://api.github.com";
const REPO = process.env.GITHUB_REPOSITORY || "polycarbindustries-ops/ai-3d-forg";
const TOKEN = process.env.GITHUB_TOKEN || "";
const BRANCH = "main";
const MANIFEST_PATH = new URL("../config/titan-task-queue.json", import.meta.url);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function classifyRun(run) {
  if (!run) return "missing";
  if (["queued", "in_progress", "waiting", "requested", "pending"].includes(run.status)) return "pending";
  if (run.status !== "completed") return "pending";
  return run.conclusion === "success" ? "success" : "failed";
}

export function retryDelayMs(attempt, backoffMinutes = [5, 15]) {
  const index = Math.max(0, Math.min(backoffMinutes.length - 1, Number(attempt || 1) - 1));
  return Number(backoffMinutes[index] || 15) * 60_000;
}

export function chooseTaskAction({ run, now = Date.now(), maxAttempts = 2, backoffMinutes = [5, 15] }) {
  const state = classifyRun(run);
  if (state === "missing") return { action: "dispatch", reason: "no run exists for current main commit" };
  if (state === "pending") return { action: "pending", reason: "workflow is still active; do not wait" };
  if (state === "success") return { action: "verified", reason: "workflow completed successfully" };
  const attempt = Number(run.run_attempt || 1);
  if (attempt >= maxAttempts) return { action: "blocked", reason: "bounded retry budget exhausted" };
  const updatedAt = Date.parse(run.updated_at || run.created_at || 0);
  const waitMs = retryDelayMs(attempt, backoffMinutes);
  if (Number.isFinite(updatedAt) && now - updatedAt < waitMs) {
    return { action: "pending", reason: "failure backoff window has not elapsed" };
  }
  return { action: "retry_failed_jobs", reason: "bounded retry window elapsed" };
}

async function request(path, { method = "GET", body } = {}) {
  if (!TOKEN) throw new Error("GITHUB_TOKEN is unavailable");
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${API}/repos/${REPO}${path}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${TOKEN}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12_000)
      });
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        const retryAfter = Number(response.headers.get("retry-after") || 0);
        await sleep(Math.min(5_000, retryAfter > 0 ? retryAfter * 1_000 : 750 * (2 ** attempt)));
        continue;
      }
      if (!response.ok) {
        const text = await response.text();
        const error = new Error(`GitHub API ${response.status}: ${text.slice(0, 300)}`);
        error.status = response.status;
        throw error;
      }
      return response.status === 204 ? null : response.json();
    } catch (error) {
      lastError = error;
      if (error?.status && error.status < 500 && error.status !== 429) throw error;
      if (attempt < 2) await sleep(500 * (2 ** attempt));
    }
  }
  throw lastError || new Error("GitHub API request failed");
}

async function latestRunForCommit(workflowId, sha) {
  const data = await request(`/actions/workflows/${workflowId}/runs?branch=${BRANCH}&per_page=30`);
  return (data.workflow_runs || [])
    .filter((run) => run.head_sha === sha)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] || null;
}

async function applyAction(workflowId, run, decision, sha) {
  if (decision.action === "dispatch") {
    await request(`/actions/workflows/${workflowId}/dispatches`, {
      method: "POST", body: { ref: BRANCH }
    });
  } else if (decision.action === "retry_failed_jobs") {
    await request(`/actions/runs/${run.id}/rerun-failed-jobs`, { method: "POST" });
  }
}

async function probeRender(baseUrl, path) {
  const checks = [];
  const get = async (url, method = "GET", body) => {
    try {
      const response = await fetch(url, {
        method,
        headers: body ? { "content-type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(9_000)
      });
      let code = "";
      try {
        const data = await response.clone().json();
        code = String(data.code || data.error || "");
      } catch {}
      return { status: response.status, code };
    } catch {
      return { status: 0, code: "NETWORK_PENDING" };
    }
  };
  const health = await get(`${baseUrl.replace(/\/$/, "")}/health`);
  checks.push({ name: "render-health", status: health.status, state: health.status === 200 ? "verified" : "pending" });
  const owner = await get(`${baseUrl.replace(/\/$/, "")}${path}`, "POST", {});
  const ownerReady = owner.status === 401 && owner.code !== "ACCESS_CODE_NOT_CONFIGURED";
  checks.push({
    name: "owner-gate",
    status: owner.status,
    code: owner.code || undefined,
    state: ownerReady ? "verified" : "pending"
  });
  return checks;
}

async function writeSummary(lines) {
  const content = lines.join("\n") + "\n";
  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, content, "utf8");
  }
  process.stdout.write(content);
}

async function main() {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
  const summary = ["## TITAN non-blocking continuation", "", `- Branch: ${BRANCH}`, "- Spend policy: ₹0; no provider generation calls", ""];
  let sha = "";
  try {
    const ref = await request(`/git/ref/heads/${BRANCH}`);
    sha = ref.object.sha;
    summary.push(`- Main commit: ${sha}`);
  } catch (error) {
    summary.push(`- GitHub queue status: **PENDING / RETRYING** — ${String(error.message || error).slice(0, 200)}`);
  }

  if (sha) {
    try {
      const regressionId = manifest.workflows.fullRegression;
      const apkId = manifest.workflows.androidApk;
      const regressionRun = await latestRunForCommit(regressionId, sha);
      const regressionDecision = chooseTaskAction({
        run: regressionRun, maxAttempts: manifest.maxAttempts, backoffMinutes: manifest.retryBackoffMinutes
      });
      summary.push(`- Full regression: **${regressionDecision.action.toUpperCase()}** — ${regressionDecision.reason}`);
      if (["dispatch", "retry_failed_jobs"].includes(regressionDecision.action)) {
        await applyAction(regressionId, regressionRun, regressionDecision, sha);
        summary.push("- Regression dispatch/retry requested; this runner does not wait for completion.");
      } else if (regressionDecision.action === "verified") {
        try {
          const apkRun = await latestRunForCommit(apkId, sha);
          const apkDecision = chooseTaskAction({
            run: apkRun, maxAttempts: manifest.maxAttempts, backoffMinutes: manifest.retryBackoffMinutes
          });
          summary.push(`- Android APK: **${apkDecision.action.toUpperCase()}** — ${apkDecision.reason}`);
          if (["dispatch", "retry_failed_jobs"].includes(apkDecision.action)) {
            await applyAction(apkId, apkRun, apkDecision, sha);
            summary.push("- APK dispatch/retry requested; Render checks continue independently.");
          }
        } catch (error) {
          summary.push(`- Android APK: **PENDING / RETRYING** — ${String(error.message || error).slice(0, 180)}`);
        }
      } else {
        summary.push("- Android APK: PENDING — regression is not verified yet.");
      }
    } catch (error) {
      summary.push(`- Build queue: **PENDING / RETRYING** — ${String(error.message || error).slice(0, 200)}`);
    }
  }

  try {
    const baseUrl = process.env.TITAN_RENDER_BASE_URL || manifest.render.baseUrl;
    const renderChecks = await probeRender(baseUrl, manifest.render.ownerProbePath);
    for (const check of renderChecks) {
      summary.push(`- Render ${check.name}: **${check.state.toUpperCase()}** (HTTP ${check.status}${check.code ? `, ${check.code}` : ""})`);
    }
  } catch (error) {
    summary.push(`- Render probe: **PENDING / RETRYING** — ${String(error.message || error).slice(0, 180)}`);
  }
  summary.push("", "Manual release gates remain manual: physical Android acceptance, owner-gate 401 evidence, and release-owner approval.");
  summary.push("Pending external actions never block this runner from evaluating independent checks.");
  await writeSummary(summary);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (error) => {
    await writeSummary([`## TITAN continuation pending\n- ${String(error.message || error).slice(0, 240)}`]);
  });
}
