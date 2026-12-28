import { setTimeout as delay } from "node:timers/promises";

const state = {
  lastRunAt: null,
  pendingJobs: 0,
  failedChecks: [],
  lastRunUrl: null,
  lastDispatchAt: 0,
  watchdogStartedAt: new Date().toISOString(),
  cloudHandoff: null
};
let watchdogStarted = false;

function safeList(value, max = 20) {
  return Array.isArray(value) ? value.slice(0, max).map(x => String(x).slice(0, 180)) : [];
}

export function getSprintRelayStatus() {
  return {
    success: true,
    node: "render-watchdog",
    lastRunAt: state.lastRunAt,
    pendingJobs: state.pendingJobs,
    failedChecks: [...state.failedChecks],
    lastRunUrl: state.lastRunUrl,
    lastDispatchAt: state.lastDispatchAt ? new Date(state.lastDispatchAt).toISOString() : null,
    watchdogStartedAt: state.watchdogStartedAt,
    dispatchConfigured: Boolean(process.env.GITHUB_DISPATCH_TOKEN),
    heartbeatConfigured: Boolean(process.env.TITAN_RELAY_SECRET),
    cloudHandoff: state.cloudHandoff ? { ...state.cloudHandoff } : null
  };
}

export function recordSprintRelayHeartbeat(body = {}) {
  state.lastRunAt = new Date().toISOString();
  state.pendingJobs = Math.max(0, Math.min(1000, Number(body.pendingJobs) || 0));
  state.failedChecks = safeList(body.failedChecks);
  state.lastRunUrl = typeof body.runUrl === "string" && /^https:\/\/github\.com\//.test(body.runUrl)
    ? body.runUrl.slice(0, 500) : null;
  if (body.cloudHandoff && typeof body.cloudHandoff === "object") {
    const item = body.cloudHandoff;
    state.cloudHandoff = {
      workflow: String(item.workflow || "TITAN 3D Auto Runner").slice(0, 100),
      runNumber: Number.isSafeInteger(Number(item.runNumber)) ? Number(item.runNumber) : null,
      cycle: Number.isSafeInteger(Number(item.cycle)) ? Number(item.cycle) : null,
      status: ["running", "success", "failure", "cancelled"].includes(item.status) ? item.status : "unknown",
      at: new Date().toISOString(),
      runUrl: typeof item.runUrl === "string" && /^https:\/\/github\.com\//.test(item.runUrl) ? item.runUrl.slice(0, 500) : null
    };
  }
  return getSprintRelayStatus();
}

async function dispatchGitHubWorkflow() {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const owner = process.env.TITAN_GITHUB_OWNER || "polycarbindustries-ops";
  const repo = process.env.TITAN_GITHUB_REPO || "ai-3d-forg";
  const workflow = process.env.TITAN_GITHUB_WORKFLOW || "titan-3d-auto-runner.yml";
  if (!token) return { skipped: true, reason: "GITHUB_DISPATCH_TOKEN not configured" };
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ref: "main" }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("GitHub workflow dispatch HTTP " + response.status);
  state.lastDispatchAt = Date.now();
  return { dispatched: true };
}

export function startSprintRelayWatchdog() {
  if (watchdogStarted) return;
  watchdogStarted = true;
  const intervalMs = 5 * 60 * 1000;
  const staleMs = 45 * 60 * 1000;
  const tick = async () => {
    const last = state.lastRunAt ? Date.parse(state.lastRunAt) : 0;
    const stale = !last || Date.now() - last > staleMs;
    const pendingStale = state.pendingJobs > 0 && stale;
    if ((stale || pendingStale) && process.env.GITHUB_DISPATCH_TOKEN &&
        Date.now() - state.lastDispatchAt > staleMs) {
      try {
        const result = await dispatchGitHubWorkflow();
        console.warn("[sprint-relay] GitHub handoff:", JSON.stringify(result));
      } catch (error) {
        console.error("[sprint-relay] GitHub handoff failed:", error.message);
      }
    }
    await delay(intervalMs).catch(() => {});
    if (watchdogStarted) void tick();
  };
  void tick();
}
