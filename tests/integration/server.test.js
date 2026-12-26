import test, { before, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.AI_PROVIDER = "mock";

const { default: server } = await import("../../server/server.js");
let baseUrl;

before(async () => {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("health and unsupported text generation routes keep their contract", async () => {
  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).service, "AI 3D FORGE");

  const unsupported = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: "a chair" })
  });
  assert.equal(unsupported.status, 501);
});

test("agent plan route responds locally without external research", async () => {
  const response = await fetch(`${baseUrl}/api/agent/plan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ inputType: "image", prompt: "" })
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).selectedEngine.id, "hunyuan3d-2-shape");
});

test("mock image generation returns a downloadable deterministic GLB", async () => {
  const response = await fetch(`${baseUrl}/api/image-to-3d`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: "data:image/png;base64,AA==" })
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.provider, "deterministic-mock");
  assert.match(result.modelUrl, /\/api\/models\//);

  const model = await fetch(`${baseUrl}${new URL(result.modelUrl).pathname}`);
  assert.equal(model.status, 200);
  assert.equal(model.headers.get("content-type"), "model/gltf-binary");
  const bytes = Buffer.from(await model.arrayBuffer());
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
});

test("mock provider fails closed outside its explicit test-only mode", async () => {
  const { createMockProvider } = await import("../../server/testing/mockProvider.js");
  const oldNodeEnv = process.env.NODE_ENV;
  const oldProvider = process.env.AI_PROVIDER;
  process.env.NODE_ENV = "production";
  process.env.AI_PROVIDER = "mock";
  assert.throws(() => createMockProvider(), /restricted/);
  process.env.NODE_ENV = oldNodeEnv;
  process.env.AI_PROVIDER = oldProvider;
});
