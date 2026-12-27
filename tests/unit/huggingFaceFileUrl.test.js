import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchHuggingFaceFile,
  isAllowedHuggingFaceHost,
  validateHuggingFaceFileUrl
} from "../../server/ai/huggingFaceFileUrl.js";

const SPACE = "https://tencent-hunyuan3d-2.hf.space";

test("allows the configured Space host and approved Hugging Face CDN hosts", () => {
  assert.equal(isAllowedHuggingFaceHost("tencent-hunyuan3d-2.hf.space", SPACE), true);
  assert.equal(isAllowedHuggingFaceHost("huggingface.co", SPACE), true);
  assert.equal(isAllowedHuggingFaceHost("cdn-lfs.huggingface.co", SPACE), true);
  assert.equal(isAllowedHuggingFaceHost("example.huggingfaceusercontent.com", SPACE), true);
  assert.equal(isAllowedHuggingFaceHost("cas-bridge.xethub.hf.co", SPACE), true);
  assert.equal(isAllowedHuggingFaceHost("other-user-space.hf.space", SPACE), false);
  assert.equal(isAllowedHuggingFaceHost("huggingface.co.attacker.example", SPACE), false);
  assert.equal(isAllowedHuggingFaceHost("attacker.example", SPACE), false);
});

test("rejects HTTP, credentials, custom ports, private IPs and unconfigured Space hosts", () => {
  for (const value of [
    "http://huggingface.co/file.glb",
    "https://user:pass@huggingface.co/file.glb",
    "https://huggingface.co:8443/file.glb",
    "https://127.0.0.1/private",
    "https://169.254.169.254/latest/meta-data",
    "https://attacker.example/file.glb",
    "https://random-space.hf.space/file.glb"
  ]) {
    assert.throws(() => validateHuggingFaceFileUrl(value, SPACE), error =>
      error.code === "HF_FILE_URL_BLOCKED");
  }
});

test("resolves relative Gradio file references against the configured Space", () => {
  const url = validateHuggingFaceFileUrl(
    "/gradio_api/file=/tmp/gradio/model.glb",
    SPACE
  );
  assert.equal(url.href, SPACE + "/gradio_api/file=/tmp/gradio/model.glb");
});

test("validates redirects and blocks redirects to private or unconfigured hosts", async () => {
  const requested = [];
  const fetchImpl = async (url, options) => {
    requested.push({ url: String(url), authorization: options.headers.get("authorization") });
    return new Response(null, {
      status: 302,
      headers: { location: "http://127.0.0.1/admin" }
    });
  };
  await assert.rejects(
    fetchHuggingFaceFile(SPACE + "/start.glb", {
      baseUrl: SPACE,
      headers: { Authorization: "Bearer private-test-token" },
      fetchImpl
    }),
    error => error.code === "HF_FILE_URL_BLOCKED"
  );
  assert.equal(requested.length, 1);
  assert.equal(requested[0].authorization, "Bearer private-test-token");
});

test("strips bearer token before following an approved cross-origin CDN redirect", async () => {
  const seen = [];
  const response = await fetchHuggingFaceFile(SPACE + "/start.glb", {
    baseUrl: SPACE,
    headers: { Authorization: "Bearer private-test-token" },
    fetchImpl: async (url, options) => {
      seen.push({ url: String(url), authorization: options.headers.get("authorization") });
      return seen.length === 1
        ? new Response(null, { status: 302, headers: { location: "https://cdn-lfs.huggingface.co/model.glb" } })
        : new Response("glTF", { status: 200 });
    }
  });
  assert.equal(response.status, 200);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].authorization, "Bearer private-test-token");
  assert.equal(seen[1].authorization, null);
});

test("enforces redirect ceiling", async () => {
  await assert.rejects(
    fetchHuggingFaceFile(SPACE + "/start.glb", {
      baseUrl: SPACE,
      maxRedirects: 1,
      fetchImpl: async () => new Response(null, {
        status: 302,
        headers: { location: "https://cdn-lfs.huggingface.co/next" }
      })
    }),
    error => error.code === "HF_FILE_REDIRECT_LIMIT"
  );
});
