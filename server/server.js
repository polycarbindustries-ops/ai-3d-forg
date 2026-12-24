
import http from "node:http";
import { randomUUID } from "node:crypto";
import { Client } from "@gradio/client";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const PORT = process.env.PORT || 3000;

const FRONTEND_ORIGIN =
  process.env.FRONTEND_ORIGIN ||
  "https://polycarbindustries-ops.github.io";

const HF_SPACE = process.env.HF_SPACE || "tencent/Hunyuan3D-2";

const HF_SPACE_URL =
  process.env.HF_SPACE_URL ||
  `https://${HF_SPACE.toLowerCase().replace("/", "-")}.hf.space`;

const MAX_IMAGE_SIZE = 7 * 1024 * 1024;
const MAX_MODEL_SIZE = 100 * 1024 * 1024;
const MODEL_TTL = 15 * 60 * 1000;

const modelFiles = new Map();

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });

  res.end(JSON.stringify(data));
}

function cors(req, res) {
  const origin = req.headers.origin;

  if (origin === FRONTEND_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type"
  );

  res.setHeader("Vary", "Origin");
}

async function readBody(req, maxSize = 10 * 1024 * 1024) {
  let body = "";

  for await (const chunk of req) {
    body += chunk;

    if (Buffer.byteLength(body) > maxSize) {
      throw new Error(
        "Image request is too large. Maximum request size is 10 MB."
      );
    }
  }

  return JSON.parse(body);
}

// Gradio FileData can be nested inside value or file.
function findFileData(node, depth = 0) {
  if (!node || depth > 7) return null;

  if (typeof node === "string") {
    if (
      node.startsWith("https://") ||
      node.startsWith("http://") ||
      node.startsWith("/tmp/gradio/") ||
      node.startsWith("/gradio_api/file=") ||
      node.startsWith("/file=")
    ) {
      return { path: node };
    }

    return null;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findFileData(item, depth + 1);
      if (found) return found;
    }

    return null;
  }

  if (typeof node !== "object") return null;

  if (node.url || node.path) {
    return {
      url: node.url || null,
      path: node.path || null
    };
  }

  for (const value of Object.values(node)) {
    const found = findFileData(value, depth + 1);
    if (found) return found;
  }

  return null;
}

// Convert a Gradio FileData reference into a Space URL.
function resolveFileUrl(fileData) {
  const raw = fileData?.url || fileData?.path;

  if (typeof raw !== "string" || !raw) {
    throw new Error("Gradio returned an empty file reference.");
  }

  if (raw.startsWith("https://") || raw.startsWith("http://")) {
    return raw;
  }

  if (raw.startsWith("/gradio_api/file=")) {
    return new URL(raw, HF_SPACE_URL).toString();
  }

  if (raw.startsWith("/file=")) {
    return new URL(
      `/gradio_api${raw}`,
      HF_SPACE_URL
    ).toString();
  }

  if (raw.startsWith("/tmp/gradio/")) {
    return new URL(
      `/gradio_api/file=${raw}`,
      HF_SPACE_URL
    ).toString();
  }

  throw new Error(
    "Gradio returned an unsupported file path format."
  );
}

// Download the generated GLB with a size limit.
async function downloadModel(fileUrl) {
  const headers = {};

  if (process.env.HF_TOKEN) {
    headers.Authorization = `Bearer ${process.env.HF_TOKEN}`;
  }

  const response = await fetch(fileUrl, {
    method: "GET",
    headers,
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error(
      `Could not download the generated model. Hugging Face returned HTTP ${response.status}.`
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
    throw new Error(
      "The downloaded file is not a valid GLB model."
    );
  }

  return buffer;
}

// Save the model temporarily on Render.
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
        // File may already have been removed.
      }
    }
  }, MODEL_TTL);

  cleanupTimer.unref?.();

  return id;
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
      mode: "image-to-3d",
      status: "running"
    });
  }

  // Serve a generated GLB from Render.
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
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": FRONTEND_ORIGIN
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
        error: "Could not serve the generated model."
      });
    }
  }

  try {
    // Image-to-3D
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
      const imageDataUrl = body.image;

      if (typeof imageDataUrl !== "string") {
        return send(res, 400, {
          success: false,
          error: "Please upload a valid image."
        });
      }

      const match = imageDataUrl.match(
        /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/
      );

      if (!match) {
        return send(res, 400, {
          success: false,
          error: "Only PNG, JPEG and WEBP images are supported."
        });
      }

      const mimeType = match[1];
      const imageBuffer = Buffer.from(match[2], "base64");

      if (
        !imageBuffer.length ||
        imageBuffer.length > MAX_IMAGE_SIZE
      ) {
        return send(res, 400, {
          success: false,
          error: "Image must be smaller than 7 MB."
        });
      }

      const imageBlob = new Blob(
        [imageBuffer],
        { type: mimeType }
      );

      const client = await Client.connect(HF_SPACE, {
        token: process.env.HF_TOKEN
      });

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
        console.error(
          "Unexpected Gradio response structure:",
          JSON.stringify(result?.data).slice(0, 3000)
        );

        return send(res, 502, {
          success: false,
          error: "Hugging Face did not return a recognizable GLB file reference."
        });
      }

      const fileUrl = resolveFileUrl(fileData);

      console.log("Gradio file reference received.");
      console.log("Downloading generated model from Hugging Face...");

      const modelBuffer = await downloadModel(fileUrl);
      const modelId = await saveModel(modelBuffer);

      const protocol =
        req.headers["x-forwarded-proto"]?.split(",")[0] ||
        "https";

      const modelUrl =
        `${protocol}://${req.headers.host}/api/models/${modelId}`;

      console.log(
        `GLB received and saved successfully. Size: ${modelBuffer.length} bytes`
      );

      return send(res, 200, {
        success: true,
        modelUrl,
        provider: HF_SPACE,
        endpoint: "/shape_generation",
        format: "glb"
      });
    }

    // Text-to-3D is currently unavailable.
    if (
      req.method === "POST" &&
      url.pathname === "/api/generate"
    ) {
      return send(res, 501, {
        success: false,
        error: "Text-to-3D is not enabled on this Hugging Face Space. Use Image-to-3D."
      });
    }

    return send(res, 404, {
      success: false,
      error: "Route not found."
    });

  } catch (error) {
    console.error("Image-to-3D error:", error.message);

    return send(res, 502, {
      success: false,
      error: error.message ||
        "Hugging Face generation failed."
    });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `AI 3D FORGE backend running on port ${PORT}`
  );

  console.log(`Hugging Face Space: ${HF_SPACE}`);
});
