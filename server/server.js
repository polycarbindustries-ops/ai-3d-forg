
import http from "node:http";
import { randomUUID } from "node:crypto";
import { Client } from "@gradio/client";

const PORT = process.env.PORT || 3000;
const FRONTEND_ORIGIN =
  process.env.FRONTEND_ORIGIN ||
  "https://polycarbindustries-ops.github.io";

const HF_SPACE = process.env.HF_SPACE || "tencent/Hunyuan3D-2";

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

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Vary", "Origin");
}

async function readBody(req, maxSize = 10 * 1024 * 1024) {
  let body = "";

  for await (const chunk of req) {
    body += chunk;

    if (Buffer.byteLength(body) > maxSize) {
      throw new Error("Image request is too large. Maximum size is 10 MB.");
    }
  }

  return JSON.parse(body);
}

function getModelUrl(output) {
  if (typeof output === "string") return output;

  if (output && typeof output === "object") {
    return (
      output.url ||
      output.path ||
      output.file?.url ||
      output.file?.path ||
      null
    );
  }

  return null;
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

  if (
    req.method === "GET" &&
    (url.pathname === "/health" || url.pathname === "/api/health")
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

  try {
    if (
      req.method === "POST" &&
      url.pathname === "/api/image-to-3d"
    ) {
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

      if (!imageBuffer.length || imageBuffer.length > 7 * 1024 * 1024) {
        return send(res, 400, {
          success: false,
          error: "Image must be smaller than 7 MB."
        });
      }

      const imageBlob = new Blob(
        [imageBuffer],
        { type: mimeType }
      );

      const clientOptions = {};

      if (process.env.HF_TOKEN) {
        clientOptions.hf_token = process.env.HF_TOKEN;
      }

      const client = await Client.connect(
        HF_SPACE,
        clientOptions
      );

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

      const output = Array.isArray(result?.data)
        ? result.data[0]
        : null;

      const modelUrl = getModelUrl(output);

      if (!modelUrl) {
        console.error("Unexpected Gradio output:", result?.data);

        return send(res, 502, {
          success: false,
          error: "Hugging Face did not return a usable GLB file."
        });
      }

      return send(res, 200, {
        success: true,
        modelUrl,
        provider: HF_SPACE,
        endpoint: "/shape_generation"
      });
    }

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
      error: error.message || "Hugging Face generation failed."
    });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`AI 3D FORGE backend running on port ${PORT}`);
});
