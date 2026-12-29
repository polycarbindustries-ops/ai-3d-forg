
import http from "node:http";
import { WebSocketServer } from "ws";
import { jungleLudoRooms } from "./jungleLudoRooms.js";
import { createJungleLudoTransport } from "./jungleLudoTransport.js";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import { Client } from "@gradio/client";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { buildAgentPlan, getAgentPlanHttpStatus } from "./agent/masterAgent.js";
import { getProviderStatuses, generateProviderReply } from "./ai/providerRegistry.js";
import { inspectEnvironment, validateStartupEnvironment } from "./config/environment.js";
import { getHuggingFaceQuotaStatus, reserveHuggingFaceFreeCall } from "./ai/huggingFaceQuotaGuard.js";
import { createGate } from "./security/gate.js";
import { buildCorsHeaders, isProtectedRoute } from "./security/httpPolicy.js";
import { getAdvisories, normalizeExternalAdvisory, recordAdvisory } from "./ai/advisory.js";
import { fetchHuggingFaceFile } from "./ai/huggingFaceFileUrl.js";
import { createIdempotencyRegistry } from "./security/idempotency.js";
import { buildAgentMeshSnapshot } from "./agent/agentRouter.js";
import { runLiveResearch } from "./research/liveResearch.js";
import { getSprintRelayStatus, recordSprintRelayHeartbeat, startSprintRelayWatchdog } from "./sprintRelay.js";
import { createSprintBot, sprintAccessGuard } from "./sprintBot.js";

const PORT = process.env.PORT || 3000;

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
const gate = createGate(process.env);
const chatIdempotency = createIdempotencyRegistry({ttlMs:10*60*1000,maxEntries:500});
const sprintBot = createSprintBot({ env: process.env, canStart: () => !gate.isStopped(), statePath: process.env.SPRINT_STATE_PATH || (process.env.RENDER_DISK_MOUNT_PATH ? path.join(process.env.RENDER_DISK_MOUNT_PATH, "titan-sprint-bot-state.json") : path.join(process.cwd(), "data", "titan-sprint-bot-state.json")) });

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });

  res.end(JSON.stringify(data));
}

function cors(req, res) {
  for (const [name, value] of Object.entries(buildCorsHeaders(req.headers.origin, ALLOWED_ORIGINS))) {
    res.setHeader(name, value);
  }
}

async function readBody(req, maxSize = 10 * 1024 * 1024) {
  let body = "";

  for await (const chunk of req) {
    body += chunk;

    if (Buffer.byteLength(body) > maxSize) {
      throw new Error(
        "Request is too large. Maximum request size exceeded."
      );
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error("Invalid JSON request body.");
  }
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

async function downloadModel(fileUrl, baseSpaceUrl) {
  const headers = {};

  if (process.env.HF_TOKEN) {
    headers.Authorization = `Bearer ${process.env.HF_TOKEN}`;
  }

  // Validate the initial URL and every redirect. The helper strips the private
  // HF bearer token before any cross-origin CDN request.
  const response = await fetchHuggingFaceFile(fileUrl, {
    baseUrl: baseSpaceUrl,
    headers,
    maxRedirects: 5
  });

  if (!response.ok) {
    throw new Error(
      `Could not download generated model. HTTP ${response.status}.`
    );
  }

  const contentLength = Number(
    response.headers.get("content-length") || 0
  );

  if (contentLength > MAX_MODEL_SIZE) {
    throw new Error("Generated model is larger than 100 MB.");
  }

  if (!response.body) {
    throw new Error("Hugging Face returned an empty file response.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalSize = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;

    totalSize += value.length;

    if (totalSize > MAX_MODEL_SIZE) {
      await reader.cancel();
      throw new Error("Generated model is larger than 100 MB.");
    }

    chunks.push(Buffer.from(value));
  }

  const buffer = Buffer.concat(chunks);

  if (
    buffer.length < 12 ||
    buffer.toString("ascii", 0, 4) !== "glTF"
  ) {
    throw new Error("Downloaded file is not a valid GLB model.");
  }

  return buffer;
}

async function saveModel(buffer) {
  const id = randomUUID();
  const filePath = path.join(os.tmpdir(), `${id}.glb`);

  await fsp.writeFile(filePath, buffer);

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

function buildModelUrl(req, modelId) {
  const protocol =
    req.headers["x-forwarded-proto"]?.split(",")[0] ||
    "https";

  return `${protocol}://${req.headers.host}/api/models/${modelId}`;
}

// Only quota and rate-limit errors trigger fallback.
function isQuotaOrSwitchableError(error) {
  if (["HF_FREE_QUOTA_LOCKED", "HF_TOKEN_MISSING"].includes(error?.code)) return false;
  const messages = [
    error?.message,
    error?.code,
    error?.name,
    error?.details,
    error?.response?.status,
    error?.status
  ].filter(value => value !== undefined && value !== null).join(" ").toLowerCase();

  return (
    error?.status === 429 ||
    /zerogpu|quota|runs? limit|rate.?limit|too many requests|resource exhausted|capacity|queue full/.test(messages)
  );
}

async function generateShapeModel(imageBlob, req) {
  reserveHuggingFaceFreeCall();
  const client = await Client.connect(HF_SPACE, {
    hf_token: process.env.HF_TOKEN,
    token: process.env.HF_TOKEN
  });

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

  const fileData = findFileData(result?.data);

  if (!fileData) {
    throw new Error(
      "Hugging Face did not return a recognizable GLB file reference."
    );
  }

  const fileUrl = resolveFileUrl(fileData, HF_SPACE_URL);

  console.log("Downloading Standard GLB...");

  const modelBuffer = await downloadModel(fileUrl, HF_SPACE_URL);
  const modelId = await saveModel(modelBuffer);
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

async function generateTexturedModel(imageBlob, req) {
  reserveHuggingFaceFreeCall();
  const client = await Client.connect(HF_TEXTURED_SPACE, {
    hf_token: process.env.HF_TOKEN,
    token: process.env.HF_TOKEN
  });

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

  const fileData = findTexturedFileData(result?.data);

  if (!fileData) {
    throw new Error(
      "Hunyuan3D-2.1 did not return a recognizable textured GLB file."
    );
  }

  const fileUrl = resolveFileUrl(fileData, HF_TEXTURED_SPACE_URL);

  console.log("Downloading textured GLB...");

  const modelBuffer = await downloadModel(fileUrl, HF_TEXTURED_SPACE_URL);
  const modelId = await saveModel(modelBuffer);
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
  preferTextured = true
) {
  if (!preferTextured) {
    return generateShapeModel(imageBlob, req);
  }

  try {
    return await generateTexturedModel(imageBlob, req);
  } catch (texturedError) {
    const errMsg =
      texturedError?.message || String(texturedError);

    console.warn(
      `Textured engine (${HF_TEXTURED_SPACE}) failed: ${errMsg}`
    );

    if (!isQuotaOrSwitchableError(texturedError)) {
      throw texturedError;
    }

    console.log(
      `Auto-Fallback: switching from ${HF_TEXTURED_SPACE} to ${HF_SPACE}...`
    );

    try {
      const fallbackResult = await generateShapeModel(
        imageBlob,
        req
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

      const combinedError = new Error(
        `Both engines failed. Textured: ${errMsg} | Standard: ${shapeMsg}`
      );
      combinedError.code = shapeError?.code || texturedError?.code || "HF_BOTH_ENGINES_FAILED";
      combinedError.status = shapeError?.status || texturedError?.status || 502;
      throw combinedError;
    }
  }
}

const server = http.createServer(async (req, res) => {
  cors(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(
    req.url,
    `http://${req.headers.host || "localhost"}`
  );

  // Owner-controlled Emergency Stop. Authentication is required to change it.
  if (req.method === "POST" && url.pathname === "/api/stop") {
    const auth = gate.authenticate(req);
    if (!auth.ok) return send(res, auth.status, { success: false, code: auth.code, error: auth.error });
    try {
      const body = await readBody(req, 1024);
      gate.setStopped(body?.stopped !== false);
    } catch {
      gate.setStopped(true);
    }
    return send(res, 200, { success: true, stopped: gate.isStopped() });
  }

  // Owner-authenticated recovery endpoint. Fail closed if owner credentials or gate are unavailable.
  if (req.method === "POST" && url.pathname === "/api/sprint/bot/recovery") {
    const access = sprintAccessGuard(req, process.env, gate);
    if (!access.ok) return send(res, access.status, { success: false, code: access.code, error: access.error });
    try {
      const body = await readBody(req, 4096);
      const botStatus = await sprintBot.requeueBlockedTasks(body?.taskIds);
      return send(res, 200, { ...botStatus, cloudHandoff: getSprintRelayStatus().cloudHandoff });
    } catch (error) {
      return send(res, error.status || 400, { success: false, code: error.code || "SPRINT_RECOVERY_FAILED", error: error.message || "Sprint recovery failed." });
    }
  }

  // Fail closed: all AI/compute POST routes require the owner access code.
  if (isProtectedRoute(req.method, url.pathname)) {
    const access = req.method === "POST" ? gate.authorize(req) : gate.authenticate(req);
    if (!access.ok) {
      return send(res, access.status, { success: false, code: access.code, error: access.error });
    }
  }

  // Owner-authenticated in-app sprint bot controls. Status is read-only; mutations are rate-limited by the owner gate.
  if (req.method === "GET" && url.pathname === "/api/sprint/bot") {
    const botStatus = await sprintBot.status();
    return send(res, 200, { ...botStatus, cloudHandoff: getSprintRelayStatus().cloudHandoff });
  }
  if (req.method === "POST" && url.pathname === "/api/sprint/bot") {
    const body = await readBody(req, 4096);
    const action = String(body?.action || "");
    let botStatus;
    if (action === "start" || action === "resume") botStatus = await sprintBot.start({ restart: action === "start" && body?.restart === true });
    else if (action === "pause") botStatus = await sprintBot.pause();
    else if (action === "next-step") botStatus = await sprintBot.nextStep();
    else if (action === "status") botStatus = await sprintBot.status();
    else return send(res, 400, { success: false, code: "INVALID_SPRINT_ACTION", error: "Use start, pause, resume, status or next-step." });
    return send(res, 200, { ...botStatus, cloudHandoff: getSprintRelayStatus().cloudHandoff });
  }

  // Public read-only operational checkpoint. Export fields are allowlisted and contain no owner data or credentials.
  if (req.method === "GET" && url.pathname === "/api/sprint/relay/checkpoint") {
    return send(res, 200, { success: true, ...(await sprintBot.exportCheckpoint()) });
  }

  // Sprint relay status is public and contains no credentials. Heartbeats require a dedicated shared secret.
  if (req.method === "GET" && url.pathname === "/api/sprint/relay") {
    return send(res, 200, getSprintRelayStatus());
  }
  if (req.method === "POST" && url.pathname === "/api/sprint/relay") {
    const expected = process.env.TITAN_RELAY_SECRET || "";
    const suppliedHeader = req.headers["x-titan-relay-secret"];
    const supplied = Array.isArray(suppliedHeader) ? suppliedHeader[0] : suppliedHeader || "";
    if (!expected || !supplied) return send(res, 503, { success: false, code: "SPRINT_RELAY_NOT_CONFIGURED" });
    const expectedHash = createHash("sha256").update(expected).digest();
    const suppliedHash = createHash("sha256").update(String(supplied)).digest();
    if (!timingSafeEqual(expectedHash, suppliedHash)) return send(res, 401, { success: false, code: "SPRINT_RELAY_UNAUTHORIZED" });
    const body = await readBody(req, 8 * 1024);
    return send(res, 200, recordSprintRelayHeartbeat(body));
  }

  // Health check
  if (
    req.method === "GET" &&
    (url.pathname === "/health" ||
      url.pathname === "/api/health")
  ) {
    return send(res, 200, {
      success: true,
      service: "AI 3D FORGE",
      provider: "Hugging Face",
      space: HF_SPACE,
      texturedSpace: HF_TEXTURED_SPACE,
      autoFallback: true,
      huggingFace3DQuota: getHuggingFaceQuotaStatus(),
      mode: "image-to-3d",
      status: "running",
      configuration: inspectEnvironment(),
      configurationWarnings: validateStartupEnvironment().errors
    });
  }

  // Serve generated GLB
  const modelMatch = url.pathname.match(
    /^\/api\/models\/([a-f0-9-]+)$/i
  );

  if (req.method === "GET" && modelMatch) {
    const id = modelMatch[1];
    const filePath = modelFiles.get(id);

    if (!filePath) {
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

      return stream.pipe(res);
    } catch (error) {
      console.error("Model serving error:", error.message);

      return send(res, 500, {
        success: false,
        error: "Could not serve generated model."
      });
    }
  }

  try {
    // AI Agent: Create generation plan
    if (
      req.method === "POST" &&
      url.pathname === "/api/agent/plan"
    ) {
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

      // Local planning remains available. An explicitly allowlisted free-tier
      // provider may add a review, but cannot execute tools or auto-apply edits.
      let liveProviderReview = null;
      let liveProviderError = null;
      try {
        liveProviderReview = await generateProviderReply({
          messages: [{
            role: "user",
            content: `Review this TITAN 3D task plan and give concise practical suggestions. Do not claim tools were executed. Input type: ${inputType || "image"}. Output style: ${outputStyle}. User request: ${prompt}`
          }]
        }, process.env);
      } catch (error) {
        liveProviderError = {
          code: error.code || "LIVE_PROVIDER_REVIEW_UNAVAILABLE",
          message: error.message || "Live provider review is unavailable.",
          provider: error.provider || null
        };
      }

      const statusCode = getAgentPlanHttpStatus(plan);

      return send(res, statusCode, {
        ...plan,
        liveProviderReview,
        liveProviderError,
        providerStatuses: getProviderStatuses(process.env),
        advisories: getAdvisories(process.env, 20),
        decisionPolicy: "advisory-only",
        autoApply: false
      });
    }

    // Unified Agent Generation Endpoint
    if (
      req.method === "POST" &&
      url.pathname === "/api/agent/generate"
    ) {
      if (!process.env.HF_TOKEN) {
        return send(res, 500, {
          success: false,
          error: "HF_TOKEN is not configured on the server."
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
        preferTextured
      );

      return send(res, 200, output);
    }

    // Standard Image-to-3D
    if (
      req.method === "POST" &&
      url.pathname === "/api/image-to-3d"
    ) {
      if (!process.env.HF_TOKEN) {
        return send(res, 500, {
          success: false,
          error: "HF_TOKEN is not configured on the server."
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

      const output = await generateShapeModel(parsed.blob, req);

      return send(res, 200, output);
    }

    // Textured Image-to-3D with Standard Auto-Fallback
    if (
      req.method === "POST" &&
      url.pathname === "/api/image-to-3d-textured"
    ) {
      if (!process.env.HF_TOKEN) {
        return send(res, 500, {
          success: false,
          error: "HF_TOKEN is not configured on the server."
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
        true
      );

      return send(res, 200, output);
    }

    // Advisory records are informational only; they never execute commands or alter settings.
    if (req.method === "GET" && url.pathname === "/api/advisories") {
      return send(res, 200, {
        success: true,
        decisionPolicy: "advisory-only",
        autoApply: false,
        advisories: getAdvisories(process.env, 40)
      });
    }

    if (req.method === "POST" && url.pathname === "/api/advisories") {
      const body = await readBody(req, 8 * 1024);
      const allowedSources = new Set(["gemini", "groq", "cohere", "cloudflare", "huggingface", "tripo", "external-provider"]);
      const source = allowedSources.has(body?.source) ? body.source : "external-provider";
      const result = normalizeExternalAdvisory(body, source);
      if (!result.ok) return send(res, 400, { success: false, code: result.error });
      return send(res, 201, { success: true, advisory: result.advisory, decision: "advisory-only", applied: false });
    }

    // Safe configuration diagnostics: names/status only, never secret values.
    if (req.method === "GET" && url.pathname === "/api/config") {
      const validation = validateStartupEnvironment();
      return send(res, validation.ok ? 200 : 503, {
        success: validation.ok,
        configuration: validation.diagnostics,
        errors: validation.errors,
        decisionPolicy: "advisory-only",
        autoApply: false
      });
    }

    // Bounded live public-source research. Only fixed public APIs are contacted.
    if (req.method === "POST" && url.pathname === "/api/research/live") {
      const body = await readBody(req, 4 * 1024);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return send(res, 400, { success: false, code: "INVALID_RESEARCH_BODY", error: "Invalid research request." });
      }
      const result = await runLiveResearch(body);
      return send(res, 200, result);
    }

    // Provider readiness: exposes capabilities only, never credentials.
    if (req.method === "GET" && url.pathname === "/api/providers") {
      return send(res, 200, {
        success: true,
        providers: getProviderStatuses(),
        agentMesh: buildAgentMeshSnapshot(process.env),
        decisionPolicy: "advisory-only",
        autoApply: false,
        huggingFace3DQuota: getHuggingFaceQuotaStatus(),
        storage: { mode: "device-local", persistentServerDatabase: false },
        worker: { mode: "manual-process", persistent: false }
      });
    }

    // Chat idempotency is scoped to authenticated owner requests and process lifetime.
    if (req.method === "POST" && url.pathname === "/api/chat") {
      const body = await readBody(req, 64 * 1024);
      const rawKey = req.headers["x-titan-queue-id"];
      const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
      const fingerprint = createHash("sha256").update(JSON.stringify(body)).digest("hex");
      const operation = async () => {
        try {
          const output = await generateProviderReply(body, process.env);
          return { status: 200, body: { success: true, ...output } };
        } catch (error) {
          const status = error.code === "PROVIDER_NOT_CONFIGURED" ? 503 :
            error.code === "INVALID_CHAT_REQUEST" ? 400 :
            error.status || 502;
          const advisory = error.advisory || recordAdvisory({
            source: "provider-registry",
            severity: "warning",
            code: error.code || "CHAT_PROVIDER_ADVISORY",
            title: "AI provider response",
            message: error.message || "AI provider request was not executed.",
            suggestion: "Review this provider response manually. No provider suggestion is automatically applied."
          });
          return {
            status,
            body: {
              success: false,
              code: error.code || "CHAT_PROVIDER_ERROR",
              error: error.message || "AI chat request failed.",
              advisory,
              advisories: error.advisories || getAdvisories(process.env, 20),
              providerStatuses: error.providerStatuses || getProviderStatuses(process.env),
              providerAttempts: error.attempts || [],
              decisionPolicy: "advisory-only",
              applied: false
            }
          };
        }
      };
      const {result,replayed}=await chatIdempotency.run(key,fingerprint,operation);
      return send(res,result.status,{...result.body,idempotentReplay:replayed});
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
    const errorMessage = error.message || "Backend request failed.";
    const statusCode =
      errorMessage === "Invalid JSON request body." ? 400 :
      errorMessage.includes("Maximum request size exceeded") ? 413 :
      error.status || 500;
    const advisory = recordAdvisory({
      source: String(error.code || "").startsWith("HF_") ? "huggingface" : "titan-backend",
      severity: statusCode >= 500 ? "warning" : "info",
      code: error.code || "BACKEND_REQUEST_ADVISORY",
      title: "Request diagnostic / suggestion",
      message: errorMessage,
      suggestion: "Treat this diagnostic as review material. It does not authorize automatic provider changes or code modifications."
    });

    return send(res, statusCode, {
      success: false,
      code: error.code || "BACKEND_REQUEST_ERROR",
      error: errorMessage,
      message: errorMessage,
      advisory,
      advisories: getAdvisories(process.env, 20),
      decisionPolicy: "advisory-only",
      applied: false
    });
  }
});

// Isolated Jungle Ludo WebSocket transport; existing HTTP routes remain unchanged.
const jungleLudoWss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
const jungleLudoTransport = createJungleLudoTransport({ rooms: jungleLudoRooms });
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
  if (url.pathname !== "/ws/jungle-ludo") return;
  const origin = req.headers.origin;
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    socket.write("HTTP/1.1 403 Forbidden\\r\\nConnection: close\\r\\n\\r\\n");
    socket.destroy();
    return;
  }
  jungleLudoWss.handleUpgrade(req, socket, head, ws => {
    jungleLudoTransport.handleConnection(ws);
    jungleLudoWss.emit("connection", ws, req);
  });
});
const startupValidation = validateStartupEnvironment();
if (!startupValidation.ok) {
  console.error("Environment configuration warnings:", startupValidation.errors.join(" "));
}
startSprintRelayWatchdog();
await sprintBot.init().then(status => console.log("[sprint-bot] startup:", JSON.stringify({ status: status.status, startedAt: status.startedAt, elapsedMinutes: status.elapsedMinutes, workerMode: status.workerMode }))).catch(error => console.error("[sprint-bot] startup blocked:", error.message));
server.listen(PORT, "0.0.0.0", () => {
  console.log(`AI 3D FORGE backend running on port ${PORT}`);
  console.log(`Shape Space: ${HF_SPACE}`);
  console.log(`Textured Space: ${HF_TEXTURED_SPACE}`);
  console.log("Auto-Fallback: enabled (Textured -> Standard)");
});
