import { Buffer } from "node:buffer";

const token = process.env.GITHUB_TOKEN || "";
const relaySecret = process.env.TITAN_RELAY_SECRET || "";
const renderBase = (process.env.RENDER_BASE_URL || "https://ai-3d-forg.onrender.com").replace(/\/$/, "");
const repository = process.env.GITHUB_REPOSITORY || "polycarbindustries-ops/ai-3d-forg";
const stateBranch = "titan-sprint-state";
const filePath = "titan-sprint-bot-state.json";

if (!token || !relaySecret) {
  console.log("[sprint-checkpoint] skipped safely: GitHub token or relay secret is unavailable.");
  process.exit(0);
}

const checkpointResponse = await fetch(renderBase + "/api/sprint/relay/checkpoint", {
  headers: { "X-Titan-Relay-Secret": relaySecret, Accept: "application/json" },
  signal: AbortSignal.timeout(12000)
});
if (!checkpointResponse.ok) {
  console.warn("[sprint-checkpoint] Render export unavailable: HTTP " + checkpointResponse.status);
  process.exit(0);
}
const document = await checkpointResponse.json();
if (document?.success !== true || document?.schemaVersion !== 1 ||
    document?.checkpoint?.version !== 1 ||
    !["stopped", "running", "paused", "completed"].includes(document.checkpoint.status)) {
  console.warn("[sprint-checkpoint] skipped: exported checkpoint failed schema validation.");
  process.exit(0);
}

const apiBase = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/$/, "");
const apiUrl = apiBase + "/repos/" + repository + "/contents/" + filePath;
const headers = {
  Accept: "application/vnd.github+json",
  Authorization: "Bearer " + token,
  "X-GitHub-Api-Version": "2022-11-28",
  "Content-Type": "application/json"
};
const existingResponse = await fetch(apiUrl + "?ref=" + encodeURIComponent(stateBranch), {
  headers, signal: AbortSignal.timeout(12000)
});
let existingSha;
if (existingResponse.ok) {
  const existing = await existingResponse.json();
  existingSha = existing.sha;
  try {
    const current = JSON.parse(Buffer.from(existing.content.replace(/\n/g, ""), "base64").toString("utf8"));
    if (JSON.stringify(current) === JSON.stringify(document)) {
      console.log("[sprint-checkpoint] checkpoint unchanged; no commit required.");
      process.exit(0);
    }
  } catch {
    // Replace malformed prior state with the newly schema-validated checkpoint.
  }
} else if (existingResponse.status !== 404) {
  console.warn("[sprint-checkpoint] GitHub checkpoint read unavailable: HTTP " + existingResponse.status);
  process.exit(0);
}

const body = {
  message: "chore(sprint): persist in-app bot checkpoint",
  content: Buffer.from(JSON.stringify(document, null, 2) + "\n").toString("base64"),
  branch: stateBranch,
  ...(existingSha ? { sha: existingSha } : {})
};
const writeResponse = await fetch(apiUrl, {
  method: "PUT", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)
});
if (!writeResponse.ok) {
  console.warn("[sprint-checkpoint] GitHub checkpoint write unavailable: HTTP " + writeResponse.status);
  process.exit(0);
}
const result = await writeResponse.json();
console.log("[sprint-checkpoint] persisted checkpoint on " + stateBranch + " at " + (result.commit?.sha || "unknown commit") + ".");
