
import http from "node:http";

const PORT = process.env.PORT || 3000;

const FRONTEND_ORIGIN =
  process.env.FRONTEND_ORIGIN ||
  "https://polycarbindustries-ops.github.io";

const TRIPO_API = "https://openapi.tripo3d.ai/v3";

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

  const url = new URL(
    req.url,
    `http://${req.headers.host || "localhost"}`
  );

  // Backend Health Check
  if (
    req.method === "GET" &&
    url.pathname === "/api/health"
  ) {
    return send(res, 200, {
      success: true,
      service: "AI 3D FORGE Backend",
      status: "running"
    });
  }

  const apiKey = process.env.TRIPO_API_KEY;

  if (!apiKey) {
    return send(res, 503, {
      success: false,
      error: "Tripo API key is not configured."
    });
  }

  try {
    // Text-to-3D Generation
    if (
      req.method === "POST" &&
      url.pathname === "/api/generate"
    ) {
      const body = await readBody(req);
      const prompt = body.prompt?.trim();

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

      const response = await fetch(
        `${TRIPO_API}/generation/text-to-model`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            prompt,
            model: "v3.5-20261108"
          })
        }
      );

      const result = await response.json();

      if (!response.ok || result.code !== 0) {
        return send(res, 502, {
          success: false,
          error:
            result.message ||
            "Tripo generation request failed."
        });
      }

      return send(res, 200, {
        success: true,
        task_id: result.data.task_id
      });
    }

    // Check Generation Task
    const taskMatch = url.pathname.match(
      /^\/api\/tasks\/([a-zA-Z0-9-]+)$/
    );

    if (
      req.method === "GET" &&
      taskMatch
    ) {
      const taskId = taskMatch[1];

      const response = await fetch(
        `${TRIPO_API}/tasks/${encodeURIComponent(taskId)}`,
        {
          headers: {
            "Authorization": `Bearer ${apiKey}`
          }
        }
      );

      const result = await response.json();

      if (!response.ok || result.code !== 0) {
        return send(res, 502, {
          success: false,
          error:
            result.message ||
            "Could not check task."
        });
      }

      return send(res, 200, {
        success: true,
        task: result.data
      });
    }

    return send(res, 404, {
      success: false,
      error: "Route not found."
    });

  } catch (error) {
    console.error("Backend error:", error.message);

    return send(res, 500, {
      success: false,
      error: "Backend request failed."
    });
  }
});

// Start Backend Server
server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `AI 3D FORGE backend running on port ${PORT}`
  );
});
