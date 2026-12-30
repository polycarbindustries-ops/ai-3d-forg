import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const base = (process.env.TITAN_SMOKE_BASE_URL || "https://ai-3d-forg.onrender.com").replace(/\/$/, "");
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, status: ok ? "PASS" : "FAIL", detail });
  process.stdout.write((ok ? "PASS " : "FAIL ") + name + (detail ? ": " + detail : "") + "\n");
};
const read = (path) => readFile(resolve(root, path), "utf8");

try {
  const response = await fetch(base + "/health", { signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch(() => ({}));
  check("API health", response.ok && body.success === true, "HTTP " + response.status);
} catch (error) { check("API health", false, error.message); }

try {
  const [shell, store, idem, server] = await Promise.all([
    read("www/js/prototype/prototypeShell.js"), read("www/js/localFirstStore.js"),
    read("server/security/idempotency.js"), read("server/server.js")
  ]);
  check("Stable queue ID + retry contract", /createQueuedChat/.test(shell) && /X-Titan-Queue-Id/.test(shell) && /listQueuedChats/.test(shell) && /updateQueuedChat/.test(shell) && /queueRetryDelayMs/.test(shell) && /LOCAL_QUEUE_LIMIT/.test(store));
  check("Server idempotency contract", /IDEMPOTENCY_KEY_REUSED/.test(idem) && /chatIdempotency\.run/.test(server) && /x-titan-queue-id/i.test(server));
} catch (error) { check("Queue/idempotency source contract", false, error.message); }

try {
  const [scene, html, assets] = await Promise.all([
    read("www/js/jungleLudo/jungleScene3D.js"),
    read("index.html"),
    read("www/js/jungleLudo/assetUrls.js")
  ]);
  check("Jungle Ludo 3D board + direct entry", /WebGLRenderer/.test(scene) && /GLTFLoader/.test(scene) && /id="jungleScene"/.test(html) && /jungleLudo\/playable\.js/.test(html));
  check("Jungle Ludo base-aware GLB assets", /import\.meta\.env\.BASE_URL/.test(scene) && /assets\/jungle-ludo/.test(assets) && /pedestal\.glb/.test(assets));
  check("Accessible live status", /aria-live/.test(html));
} catch (error) { check("Jungle Ludo web entry wiring", false, error.message); }

try {
  const css = await read("www/css/main.css");
  check("Responsive/focus CSS baseline", /@media\s*\(max-width/.test(css) && /:focus/.test(css));
} catch (error) { check("Responsive/focus CSS baseline", false, error.message); }

try {
  const response = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Titan-Queue-Id": "smoke-test-key-0001" },
    body: JSON.stringify({ messages: [] }), signal: AbortSignal.timeout(15000)
  });
  const body = await response.json().catch(() => ({}));
  check("Owner gate fails closed without a secret", response.status === 401 || response.status === 503, "HTTP " + response.status + " " + (body.code || ""));
} catch (error) { check("Owner gate fails closed without a secret", false, error.message); }

const failed = results.filter(item => item.status === "FAIL");
process.stdout.write(JSON.stringify({ base, passed: results.length - failed.length, failed: failed.length, results }, null, 2) + "\n");
if (failed.length) process.exitCode = 1;
