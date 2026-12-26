
import http from "node:http";
import { randomUUID } from "node:crypto";
import { Client } from "@gradio/client";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { buildAgentPlan } from "./agent/masterAgent.js";
import { createRouteSecurity } from "./security/routeSecurity.js";
import { createPostgresRevocationStore } from "./security/postgresRevocationStore.js";
import { createPostgresGovernanceStore } from "./security/postgresGovernanceStore.js";
import { createPostgresExecutionCoordinator } from "./security/postgresExecutionCoordinator.js";
import { createPostgresUsageMeter } from "./security/postgresUsageMeter.js";
import { createProviderHealthMonitor } from "./agent/providerHealthMonitor.js";
import { applySecurityHeaders, resolvePublicApiOrigin, safePublicError } from "./security/httpHardening.js";
import { createProviderProbeAdapters } from "./agent/providerProbeAdapters.js";
import { createPostgresProviderHealthStore } from "./security/postgresProviderHealthStore.js";
import { downloadProviderFile, validateProviderUrl } from "./security/providerDownloadGuard.js";
import { createPostgresRateLimiter } from "./security/postgresRateLimiter.js";
import { toPublicAgentPlan, toPublicGenerationResult } from "./security/publicResponsePolicy.js";
import { searchPublicSoftwareSignals } from "./agent/publicSoftwareSignals.js";

const PORT = process.env.PORT || 3000;
const PUBLIC_API_ORIGIN = resolvePublicApiOrigin(process.env);

const FRONTEND_ORIGIN =
  process.env.FRONTEND_ORIGIN ||
  "https://polycarbindustries-ops.github.io";

const ALLOWED_ORIGINS = new Set([
  FRONTEND_ORIGIN,
  "https://localhost",
  "capacitor://localhost",
  ...(process.env.EXTRA_ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
]);

const HF_SPACE = process.env.HF_SPACE || "tencent/Hunyuan3D-2";

const HF_TEXTURED_SPACE =
  process.env.HF_TEXTURED_SPACE || "tencent/Hunyuan3D-2.1";

const HF_SPACE_URL =
  process.env.HF_SPACE_URL ||
  `https://${HF_SPACE.toLowerCase().replace(/\//g, "-").replace(/[^a-z0-9-]/g, "-")}.hf.space`;

const HF_TEXTURED_SPACE_URL =
  process.env.HF_TEXTURED_SPACE_URL ||
  `https://${HF_TEXTURED_SPACE.toLowerCase().replace(/\//g, "-").replace(/[^a-z0-9-]/g, "-")}.hf.space`;

const MAX_IMAGE_SIZE = 7 * 1024 * 1024;
const MAX_MODEL_SIZE = 100 * 1024 * 1024;
const MODEL_TTL = 15 * 60 * 1000;

const modelFiles = new Map();
let revocationStore = null;
let governanceStore = null;
let executionCoordinator = null;
let usageMeter = null;
let providerHealthStore = null;
let rateLimiter = null;
if (process.env.TITAN_DATABASE_URL) {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: process.env.TITAN_DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000
  });
  pool.on("error", () => console.error("TITAN security database pool error."));
  revocationStore = createPostgresRevocationStore({ pool });
  governanceStore = createPostgresGovernanceStore({ pool });
  executionCoordinator = createPostgresExecutionCoordinator({ pool, maxActiveExecutions: Number(process.env.TITAN_MAX_ACTIVE_EXECUTIONS || 8) });
  usageMeter = createPostgresUsageMeter({ pool });
  providerHealthStore = createPostgresProviderHealthStore({ pool });
  if (typeof process.env.TITAN_RATE_LIMIT_KEY_SECRET === "string" && process.env.TITAN_RATE_LIMIT_KEY_SECRET.length >= 16) {
    rateLimiter = createPostgresRateLimiter({ pool, keySecret: process.env.TITAN_RATE_LIMIT_KEY_SECRET });
  }
}
const providerProbeAdapters = createProviderProbeAdapters({ env: process.env });
const providerHealthMonitor = createProviderHealthMonitor({
  providers: [
    ...(process.env.OPENAI_API_KEY ? [{ id: "openai" }] : []),
    ...(process.env.GEMINI_API_KEY ? [{ id: "gemini" }] : [])
  ],
  probes: providerProbeAdapters,
  ...(providerHealthStore ? { store: providerHealthStore } : {})
});
if (providerHealthStore) {
  try {
    await providerHealthMonitor.initialize();
  } catch {
    console.error("Provider health snapshot restore failed; strict health remains unknown.");
  }
}

const routeSecurity = createRouteSecurity({ revocationStore, governanceStore, executionCoordinator, usageMeter, providerHealthMonitor, rateLimiter });

function assertNotAborted(signal) {
  if (signal?.aborted) throw new Error("Generation cancelled by TITAN Emergency Stop.");
}

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });

  res.end(JSON.stringify(data));
}

function cors(req, res) {
  const origin = req.headers.origin;

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS"
  );
  res.setHeader("Access-Control-Max-Age", "600");

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  res.setHeader("Vary", "Origin");
}

async function readBody(req, maxSize = 10 * 1024 * 1024) {
  const declaredLength = req.headers["content-length"];
  if (declaredLength !== undefined) {
    if (!/^\d+$/.test(declaredLength)) throw new Error("Invalid Content-Length.");
    if (Number(declaredLength) > maxSize) throw new Error("Request body exceeds configured limit.");
  }
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxSize) throw new Error("Request body exceeds configured limit.");
    chunks.push(buffer);
  }
  if (totalBytes === 0) throw new Error("Request body is required.");
  try { return JSON.parse(Buffer.concat(chunks, totalBytes).toString("utf8")); }
  catch { throw new Error("Invalid JSON request body."); }
}

function parseImageBlob(body) {
  const imageDataUrl = body?.image;

  if (typeof imageDataUrl !== "string") {
    return { error: "Please upload a valid image." };
  }

  const match = imageDataUrl.match(
    /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/
  );

  if (!match) {
    return {
      error: "Only PNG, JPEG and WEBP images are supported."
    };
  }

  const mimeType = match[1];
  const imageBuffer = Buffer.from(match[2], "base64");

  if (!imageBuffer.length || imageBuffer.length > MAX_IMAGE_SIZE) {
    return { error: "Image must be smaller than 7 MB." };
  }

  return {
    blob: new Blob([imageBuffer], { type: mimeType })
  };
}

function collectAllFileData(node, list = [], depth = 0) {
  if (!node || depth > 7) return list;

  if (typeof node === "string") {
    if (
      node.startsWith("https://") ||
      node.startsWith("http://") ||
      node.startsWith("/tmp/gradio/") ||
      node.startsWith("/gradio_api/file=") ||
      node.startsWith("/file=")
    ) {
      list.push({ path: node });
    }

    return list;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      collectAllFileData(item, list, depth + 1);
    }

    return list;
  }

  if (typeof node !== "object") return list;

  if (node.url || node.path) {
    list.push({
      url: node.url || null,
      path: node.path || null
    });

    return list;
  }

  for (const value of Object.values(node)) {
    collectAllFileData(value, list, depth + 1);
  }

  return list;
}

function findFileData(node) {
  const all = collectAllFileData(node);
  return all.length ? all[0] : null;
}

function findTexturedFileData(node) {
  const all = collectAllFileData(node);

  if (!all.length) return null;

  const glbFiles = all.filter((file) => {
    const ref = `${file.url || ""} ${file.path || ""}`.toLowerCase();
    return ref.includes(".glb");
  });

  const texturedMatch = glbFiles.find((file) => {
    const ref = `${file.url || ""} ${file.path || ""}`.toLowerCase();
    return ref.includes("textured") || ref.includes("paint");
  });

  if (texturedMatch) return texturedMatch;

  if (glbFiles.length) {
    return glbFiles[glbFiles.length - 1];
  }

  return all[all.length - 1];
}

function resolveFileUrl(fileData, baseSpaceUrl = HF_SPACE_URL) {
  const raw = fileData?.url || fileData?.path;

  if (typeof raw !== "string" || !raw) {
    throw new Error("Gradio returned an empty file reference.");
  }

  if (raw.startsWith("https://") || raw.startsWith("http://")) {
    return raw;
  }

  if (raw.startsWith("/gradio_api/file=")) {
    return new URL(raw, baseSpaceUrl).toString();
  }

  if (raw.startsWith("/file=")) {
    return new URL(`/gradio_api${raw}`, baseSpaceUrl).toString();
  }

  if (raw.startsWith("/tmp/gradio/")) {
    return `${baseSpaceUrl}/gradio_api/file=${encodeURIComponent(raw)}`;
  }

  throw new Error(
    "Gradio returned an unsupported file path format."
  );
}

async function downloadModel(fileUrl, signal) {
  const safeUrl = validateProviderUrl(fileUrl);
  const buffer = await downloadProviderFile(safeUrl.toString(), {
    signal,
    token: process.env.HF_TOKEN,
    maxBytes: MAX_MODEL_SIZE
  });

  if (
    buffer.length < 12 ||
    buffer.toString("ascii", 0, 4) !== "glTF"
  ) {
    throw new Error("Downloaded file is not a valid GLB model.");
  }

  return buffer;
}

async function saveModel(buffer, signal) {
  assertNotAborted(signal);
  const id = randomUUID();
  const filePath = path.join(os.tmpdir(), `${id}.glb`);

  await fsp.writeFile(filePath, buffer);
  if (signal?.aborted) {
    try { await fsp.unlink(filePath); } catch {}
    throw new Error("Generation cancelled by TITAN Emergency Stop.");
  }

  modelFiles.set(id, filePath);

  const cleanupTimer = setTimeout(async () => {
    const savedPath = modelFiles.get(id);

    if (savedPath) {
      modelFiles.delete(id);

      try {
        await fsp.unlink(savedPath);
      } catch {
        // File may already be removed.
      }
    }
  }, MODEL_TTL);

  cleanupTimer.unref?.();

  return id;
}

function buildModelUrl(_req, modelId) {
  return `${PUBLIC_API_ORIGIN}/api/models/${modelId}`;
}

// Only quota and rate-limit errors trigger fallback.
function isQuotaOrSwitchableError(errorMessage = "") {
  const msg = String(errorMessage).toLowerCase();

  return (
    msg.includes("zerogpu") ||
    msg.includes("quota") ||
    msg.includes("runs limit") ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  );
}

async function generateShapeModel(imageBlob, req, signal) {
  assertNotAborted(signal);
  const client = await Client.connect(HF_SPACE, {
    hf_token: process.env.HF_TOKEN,
    token: process.env.HF_TOKEN
  });

  assertNotAborted(signal);
  console.log(`Calling ${HF_SPACE} /shape_generation...`);

  const result = await client.predict("/shape_generation", {
    caption: null,
    image: imageBlob,
    mv_image_front: null,
    mv_image_back: null,
    mv_image_left: null,
    mv_image_right: null,
    steps: 30,
    guidance_scale: 5,
    seed: 1234,
    octree_resolution: 256,
    check_box_rembg: true,
    num_chunks: 8000,
    randomize_seed: true
  });

  assertNotAborted(signal);
  const fileData = findFileData(result?.data);

  if (!fileData) {
    throw new Error(
      "Hugging Face did not return a recognizable GLB file reference."
    );
  }

  const fileUrl = resolveFileUrl(fileData, HF_SPACE_URL);

  console.log("Downloading Standard GLB...");

  const modelBuffer = await downloadModel(fileUrl, signal);
  assertNotAborted(signal);
  const modelId = await saveModel(modelBuffer, signal);
  const modelUrl = buildModelUrl(req, modelId);

  console.log(
    `Standard GLB saved successfully. Size: ${modelBuffer.length} bytes`
  );

  return {
    success: true,
    modelUrl,
    provider: HF_SPACE,
    endpoint: "/shape_generation",
    textured: false,
    format: "glb"
  };
}

async function generateTexturedModel(imageBlob, req, signal) {
  assertNotAborted(signal);
  const client = await Client.connect(HF_TEXTURED_SPACE, {
    hf_token: process.env.HF_TOKEN,
    token: process.env.HF_TOKEN
  });

  assertNotAborted(signal);
  console.log(`Calling ${HF_TEXTURED_SPACE} /generation_all...`);

  const result = await client.predict("/generation_all", {
    image: imageBlob,
    mv_image_front: null,
    mv_image_back: null,
    mv_image_left: null,
    mv_image_right: null,
    steps: 30,
    guidance_scale: 5,
    seed: 1234,
    octree_resolution: 256,
    check_box_rembg: true,
    num_chunks: 8000,
    randomize_seed: true
  });

  assertNotAborted(signal);
  const fileData = findTexturedFileData(result?.data);

  if (!fileData) {
    throw new Error(
      "Hunyuan3D-2.1 did not return a recognizable textured GLB file."
    );
  }

  const fileUrl = resolveFileUrl(fileData, HF_TEXTURED_SPACE_URL);

  console.log("Downloading textured GLB...");

  const modelBuffer = await downloadModel(fileUrl, signal);
  assertNotAborted(signal);
  const modelId = await saveModel(modelBuffer, signal);
  const modelUrl = buildModelUrl(req, modelId);

  console.log(
    `Textured GLB saved successfully. Size: ${modelBuffer.length} bytes`
  );

  return {
    success: true,
    modelUrl,
    provider: HF_TEXTURED_SPACE,
    endpoint: "/generation_all",
    textured: true,
    format: "glb"
  };
}

async function generateWithAutoFallback(
  imageBlob,
  req,
  preferTextured = true,
  signal
) {
  if (!preferTextured) {
    assertNotAborted(signal);
    return generateShapeModel(imageBlob, req, signal);
  }

  try {
    assertNotAborted(signal);
    return await generateTexturedModel(imageBlob, req, signal);
  } catch (texturedError) {
    const errMsg =
      texturedError?.message || String(texturedError);

    console.warn(
      `Textured engine (${HF_TEXTURED_SPACE}) failed: ${errMsg}`
    );

    assertNotAborted(signal);
    if (!isQuotaOrSwitchableError(errMsg)) {
      throw texturedError;
    }

    console.log(
      `Auto-Fallback: switching from ${HF_TEXTURED_SPACE} to ${HF_SPACE}...`
    );

    try {
      const fallbackResult = await generateShapeModel(
        imageBlob,
        req,
        signal
      );

      return {
        ...fallbackResult,
        fallbackUsed: true,
        fallbackFrom: HF_TEXTURED_SPACE,
        fallbackReason: errMsg,
        message:
          "Textured quota reached. Standard 3D model generated automatically."
      };
    } catch (shapeError) {
      const shapeMsg =
        shapeError?.message || String(shapeError);

      throw new Error(
        `Both engines failed. Textured: ${errMsg} | Standard: ${shapeMsg}`
      );
    }
  }
}

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res);
  cors(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(
    req.url,
    `http://${req.headers.host || "localhost"}`
  );

  // Health check
  if (
    req.method === "GET" &&
    (url.pathname === "/health" ||
      url.pathname === "/api/health")
  ) {
    return send(res, 200, { success: true, status: "ok" });
  }

  // Owner-only security administration endpoints.
  try {
  if (url.pathname.startsWith("/api/admin/")) {
    const owner = await routeSecurity.requireOwner(req);
    if (!owner.allowed) return send(res, owner.statusCode, { success: false, error: owner.reason });

    if (req.method === "GET" && url.pathname === "/api/admin/providers/health") {
      const result = await routeSecurity.getProviderHealth(req);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { providers: result.providers } : { error: result.reason }) });
    }
    if (req.method === "POST" && url.pathname === "/api/admin/providers/health/check") {
      const body = await readBody(req, 4 * 1024);
      const result = await routeSecurity.checkProviderHealth(req, body?.providerIds);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { providers: result.providers } : { error: result.reason }) });
    }
    const providerAdminPrefix = "/api/admin/providers/";
    if (req.method === "PUT" && url.pathname.startsWith(providerAdminPrefix) && url.pathname.endsWith("/budget")) {
      const providerId = url.pathname.slice(providerAdminPrefix.length, -"/budget".length);
      const body = await readBody(req, 16 * 1024);
      const result = await routeSecurity.setProviderBudget(req, { ...body, providerId });
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { budget: result.budget } : { error: result.reason }) });
    }
    if (req.method === "GET" && url.pathname.startsWith(providerAdminPrefix) && url.pathname.endsWith("/reservations/stale")) {
      const providerId = url.pathname.slice(providerAdminPrefix.length, -"/reservations/stale".length);
      const olderThanMs = Number(url.searchParams.get("olderThanMs") || 30 * 60 * 1000);
      const result = await routeSecurity.getStaleProviderReservations(req, providerId, olderThanMs);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { reservations: result.reservations } : { error: result.reason }) });
    }
    if (req.method === "GET" && url.pathname.startsWith(providerAdminPrefix) && url.pathname.endsWith("/usage")) {
      const providerId = url.pathname.slice(providerAdminPrefix.length, -"/usage".length);
      const result = await routeSecurity.getProviderUsage(req, providerId);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { usage: result.usage } : { error: result.reason }) });
    }
    if (req.method === "POST" && url.pathname === "/api/admin/session/revoke") {
      const result = await routeSecurity.revokeCurrentSession(req);
      return send(res, result.statusCode, {
        success: result.allowed,
        ...(result.allowed ? { sessionRevoked: true } : { error: result.reason })
      });
    }
    if (req.method === "POST" && url.pathname === "/api/admin/permissions") {
      const body = await readBody(req, 16 * 1024);
      const result = await routeSecurity.grantPermission(req, body?.route, body?.ttlMs);
      return send(res, result.statusCode, {
        success: result.allowed,
        ...(result.allowed ? { grant: result.grant } : { error: result.reason })
      });
    }
    const revokePrefix = "/api/admin/permissions/";
    const revokeId = url.pathname.startsWith(revokePrefix) ? url.pathname.slice(revokePrefix.length) : "";
    if (req.method === "DELETE" && /^[a-f0-9-]+$/i.test(revokeId)) {
      const result = await routeSecurity.revokePermission(req, revokeId);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? {} : { error: result.reason }) });
    }
    if (req.method === "POST" && url.pathname === "/api/admin/emergency-stop") {
      const body = await readBody(req, 16 * 1024);
      const result = await routeSecurity.emergencyStop(req, body?.reason);
      return send(res, result.statusCode, {
        success: result.allowed,
        ...(result.allowed ? { stopped: true, abortRequests: result.abortRequests } : { error: result.reason })
      });
    }
    if (req.method === "POST" && url.pathname === "/api/admin/emergency-stop/reset") {
      const body = await readBody(req, 16 * 1024);
      const result = await routeSecurity.resetEmergencyStop(req, body?.acknowledged);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { stopped: false } : { error: result.reason }) });
    }
    if (req.method === "GET" && url.pathname === "/api/admin/security/status") {
      const result = await routeSecurity.getOwnerStatus(req);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? result.status : { error: result.reason }) });
    }
    if (req.method === "GET" && url.pathname === "/api/admin/security/audit") {
      const result = await routeSecurity.getOwnerAudit(req);
      return send(res, result.statusCode, { success: result.allowed, ...(result.allowed ? { audit: result.audit } : { error: result.reason }) });
    }
    return send(res, 404, { success: false, error: "Admin route not found." });
  }

  } catch (error) {
    console.warn("Admin request rejected:", error?.name || "Error");
    return send(res, 400, { success: false, error: "Invalid admin request." });
  }

  // User-initiated public market intelligence; owner-authenticated and separately permission-gated.
  if (req.method === "POST" && url.pathname === "/api/market-intelligence/search") {
    const action = await routeSecurity.beginAction(req, "marketResearch");
    if (!action.allowed) return send(res, action.statusCode, { success: false, error: action.reason });
    try {
      const body = await readBody(req, 8 * 1024);
      if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.query !== "string") {
        return send(res, 400, { success: false, error: "A research query is required." });
      }
      const query = body.query.replace(/[\\u0000-\\u001f\\u007f]/g, " ").replace(/\\s+/g, " ").trim();
      if (query.length < 2 || query.length > 100) return send(res, 400, { success: false, error: "Query must be 2–100 characters." });
      const signals = await searchPublicSoftwareSignals(query);
      const records = signals.sources.flatMap(source => source.records.map(record => ({ ...record, sourceName: source.sourceName })));
      const github = signals.sources.find(source => source.sourceName === "GitHub");
      const issueCount = github?.aggregateMetrics?.matchingPublicIssueEntries ?? null;
      const competitorSignals = records.slice(0, 15).map(record => ({
        name: record.title, source: record.sourceName, url: record.url, metrics: record.metrics,
        confidence: "medium", evidence: "Public platform metadata; platform-native metrics only."
      }));
      const opportunities = [];
      if (records.length) opportunities.push({ title: "Validate workflow differentiation", rationale: "Public projects and packages exist for this query. Compare onboarding, interoperability, reliability and workflow coverage directly before prioritizing.", confidence: "low-to-medium" });
      if (issueCount !== null && issueCount > 0) opportunities.push({ title: "Investigate recurring user friction", rationale: "GitHub reports matching public issue entries. Counts alone do not reveal issue themes; inspect source projects and their public issue pages manually.", confidence: "low" });
      if (!opportunities.length) opportunities.push({ title: "Gather stronger demand evidence", rationale: "Available public metadata is insufficient to identify a defensible product opportunity. Seek permitted surveys, customer interviews or licensed datasets.", confidence: "low" });
      const result = {
        success: true, status: signals.status, query: signals.query, researchedAt: signals.researchedAt,
        evidenceLevel: signals.evidenceLevel, sources: signals.sources, sourceChecks: signals.sourceChecks,
        competitorSignals, demandSignals: {
          githubMatchingPublicIssueEntries: issueCount,
          interpretation: "Discovery-volume indicators only. Downloads, stars, likes and issue counts are not users, revenue, willingness to pay or market share.",
          confidence: issueCount === null ? "low" : "low-to-medium"
        },
        featureGapAnalysis: { findings: [], note: "No feature gap is asserted from popularity metrics alone. Compare documented features and user-reported needs using separately reviewed public sources.", confidence: "low" },
        productOpportunities: opportunities,
        limitations: signals.limitations
      };
      return send(res, 200, result);
    } finally { action.finish(); }
  }

  // Serve generated GLB
  const modelMatch = url.pathname.match(
    /^\/api\/models\/([a-f0-9-]+)$/i
  );

  if (req.method === "GET" && modelMatch) {
    const action = await routeSecurity.beginAction(req, "modelDownload");
    if (!action.allowed) return send(res, action.statusCode, { success: false, error: action.reason });
    const finish = () => action.finish();
    res.once("close", finish);
    const id = modelMatch[1];
    const filePath = modelFiles.get(id);

    if (!filePath) {
      finish();
      return send(res, 404, {
        success: false,
        error: "Model expired or not found. Generate it again."
      });
    }

    try {
      const stat = await fsp.stat(filePath);

      res.writeHead(200, {
        "Content-Type": "model/gltf-binary",
        "Content-Length": stat.size,
        "Content-Disposition": 'inline; filename="model.glb"',
        "Cache-Control": "no-store"
      });

      const stream = fs.createReadStream(filePath);

      stream.on("error", () => {
        if (!res.headersSent) {
          send(res, 500, {
            success: false,
            error: "Could not read the generated model."
          });
        } else {
          res.destroy();
        }
      });

      stream.once("end", finish);
      stream.once("error", finish);
      return stream.pipe(res);
    } catch (error) {
      finish();
      console.error("Model serving error:", error.message);

      return send(res, 500, {
        success: false,
        error: "Could not serve generated model."
      });
    }
  }

  try {
    // AI Agent: Create generation plan (owner-authenticated and permission-gated).
    if (
      req.method === "POST" &&
      url.pathname === "/api/agent/plan"
    ) {
      const action = await routeSecurity.beginAction(req, "agentPlan");
      if (!action.allowed) return send(res, action.statusCode, { success: false, error: action.reason });
      try {
      const body = await readBody(req, 32 * 1024);

      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return send(res, 400, {
          success: false,
          error: "Invalid request body."
        });
      }

      const {
        inputType,
        outputStyle = "standard",
        prompt = ""
      } = body;

      if (
        typeof prompt !== "string" ||
        typeof outputStyle !== "string"
      ) {
        return send(res, 400, {
          success: false,
          error: "Invalid prompt or output style."
        });
      }

      const plan = await buildAgentPlan({
        inputType,
        outputStyle,
        prompt
      });

      const statusCode =
        plan.status === "invalid-input" ? 400 :
        plan.status === "engine-unavailable" ? 503 :
        200;

      return send(res, statusCode, toPublicAgentPlan(plan));
      } finally { action.finish(); }
    }

    // Unified Agent Generation Endpoint
    if (
      req.method === "POST" &&
      url.pathname === "/api/agent/generate"
    ) {
      const action = await routeSecurity.beginAction(req, "modelGenerate");
      if (!action.allowed) return send(res, action.statusCode, { success: false, error: action.reason });
      try {
      if (!process.env.HF_TOKEN) {
        return send(res, 500, {
          success: false,
          error: "3D generation is temporarily unavailable."
        });
      }

      const body = await readBody(req);
      const parsed = parseImageBlob(body);

      if (parsed.error) {
        return send(res, 400, {
          success: false,
          error: parsed.error
        });
      }

      const preferTextured = body?.outputStyle === "textured";

      const output = await generateWithAutoFallback(
        parsed.blob,
        req,
        preferTextured,
        action.signal
      );

      return send(res, 200, toPublicGenerationResult(output));
      } finally { action.finish(); }
    }

    // Standard Image-to-3D
    if (
      req.method === "POST" &&
      url.pathname === "/api/image-to-3d"
    ) {
      const action = await routeSecurity.beginAction(req, "modelGenerate");
      if (!action.allowed) return send(res, action.statusCode, { success: false, error: action.reason });
      try {
      if (!process.env.HF_TOKEN) {
        return send(res, 500, {
          success: false,
          error: "3D generation is temporarily unavailable."
        });
      }

      const body = await readBody(req);
      const parsed = parseImageBlob(body);

      if (parsed.error) {
        return send(res, 400, {
          success: false,
          error: parsed.error
        });
      }

      const output = await generateShapeModel(parsed.blob, req, action.signal);

      return send(res, 200, toPublicGenerationResult(output));
      } finally { action.finish(); }
    }

    // Textured Image-to-3D with Standard Auto-Fallback
    if (
      req.method === "POST" &&
      url.pathname === "/api/image-to-3d-textured"
    ) {
      const action = await routeSecurity.beginAction(req, "modelGenerate");
      if (!action.allowed) return send(res, action.statusCode, { success: false, error: action.reason });
      try {
      if (!process.env.HF_TOKEN) {
        return send(res, 500, {
          success: false,
          error: "3D generation is temporarily unavailable."
        });
      }

      const body = await readBody(req);
      const parsed = parseImageBlob(body);

      if (parsed.error) {
        return send(res, 400, {
          success: false,
          error: parsed.error
        });
      }

      const output = await generateWithAutoFallback(
        parsed.blob,
        req,
        true,
        action.signal
      );

      return send(res, 200, toPublicGenerationResult(output));
      } finally { action.finish(); }
    }

    // Text-to-3D unavailable
    if (
      req.method === "POST" &&
      url.pathname === "/api/generate"
    ) {
      return send(res, 501, {
        success: false,
        error: "Text-to-3D is not enabled yet. Use Image-to-3D."
      });
    }

    return send(res, 404, {
      success: false,
      error: "Route not found."
    });

  } catch (error) {
    console.error("Backend request failed:", error?.name || "Error");
    return send(res, 502, safePublicError());
  }
});

server.requestTimeout = 5 * 60 * 1000;
server.headersTimeout = 15 * 1000;
server.keepAliveTimeout = 5 * 1000;
server.maxHeadersCount = 100;

if (process.env.NODE_ENV !== "test") {
server.listen(PORT, "0.0.0.0", () => {
  console.log(`AI 3D FORGE backend running on port ${PORT}`);
  console.log(`Shape Space: ${HF_SPACE}`);
  console.log(`Textured Space: ${HF_TEXTURED_SPACE}`);
  console.log("Auto-Fallback: enabled (Textured -> Standard)");
  if (!routeSecurity.isConfigured()) console.error("SECURITY: protected API routes disabled until TITAN authentication is configured.");
});
}

export { server, routeSecurity };
