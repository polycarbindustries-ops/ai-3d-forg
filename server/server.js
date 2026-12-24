import http from "node:http";
import { Client } from "@gradio/client";

const PORT = process.env.PORT || 3000;

const FRONTEND_ORIGIN =
  process.env.FRONTEND_ORIGIN ||
  "https://polycarbindustries-ops.github.io";

// Optional: Free Hugging Face Space for Text-to-3D (no paid API key required)
// Optionally add HF_TOKEN in Render Environment for slightly higher free daily quota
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

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20000) {
      throw new Error("Request body too large");
    }
  }
  return JSON.parse(body);
}

const server = http.createServer(async (req, res) => {
  cors(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // Backend Health Check (supports both /health and /api/health)
  if (
    req.method === "GET" &&
    (url.pathname === "/health" || url.pathname === "/api/health")
  ) {
    return send(res, 200, {
      success: true,
      service: "AI 3D FORGE Free Backend",
      provider: "Hugging Face ZeroGPU",
      space: HF_SPACE,
      status: "running"
    });
  }

  try {
    // Free Text-to-3D Generation via Hugging Face Space
    if (req.method === "POST" && url.pathname === "/api/generate") {
      const body = await readBody(req);
      const prompt = body.prompt?.trim();
      const style = body.style || "Realistic";

      if (
        typeof prompt !== "string" ||
        prompt.length < 3 ||
        prompt.length > 300
      ) {
        return send(res, 400, {
          success: false,
          error: "Prompt must contain 3 to 300 characters."
        });
      }

      const fullPrompt = `${prompt}, ${style} style, clean 3D game asset`;

      const clientOptions = {};
      if (process.env.HF_TOKEN) {
        clientOptions.hf_token = process.env.HF_TOKEN;
      }

      const client = await Client.connect(HF_SPACE, clientOptions);

      // Call the free Space generation endpoint
      const result = await client.predict("/generation_all", {
        caption: fullPrompt,
        image: null,
        steps: 30,
        guidance_scale: 5.5,
        seed: Math.floor(Math.random() * 100000),
        octree_resolution: 256,
        check_box_rembg: true
      });

      const outputs = Array.isArray(result?.data) ? result.data : [];
      let modelUrl = null;

      for (const item of outputs) {
        if (typeof item === "string" && item.includes(".glb")) {
          modelUrl = item;
          break;
        }
        if (item && typeof item === "object" && item.url) {
          modelUrl = item.url;
          break;
        }
      }

      if (!modelUrl) {
        return send(res, 502, {
          success: false,
          error: "Model generated, but GLB URL was not returned by the free Space."
        });
      }

      return send(res, 200, {
        success: true,
        modelUrl,
        provider: HF_SPACE
      });
    }

    return send(res, 404, {
      success: false,
      error: "Route not found."
    });
  } catch (error) {
    console.error("Free backend error:", error.message);

    return send(res, 502, {
      success: false,
      error:
        error.message ||
        "Free Hugging Face 3D server is busy right now. Please try again in a minute."
    });
  }
});

// Start Backend Server
server.listen(PORT, "0.0.0.0", () => {
  console.log(`AI 3D FORGE free backend running on port ${PORT}`);
});
