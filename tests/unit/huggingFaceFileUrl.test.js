import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchHuggingFaceFile,
  isAllowedHuggingFaceHost,
  validateHuggingFaceFileUrl
} from "../../server/ai/huggingFaceFileUrl.js";

test("allows approved Hugging Face and CDN hostnames only", () => {
  assert.equal(isAllowedHuggingFaceHost("huggingface.co"), true);
  assert.equal(isAllowedHuggingFaceHost("cdn-lfs.huggingface.co"), true);
  assert.equal(isAllowedHuggingFaceHost("example.hf.space"), true);
  assert.equal(isAllowedHuggingFaceHost("cas-bridge.xethub.hf.co"), true);
  assert.equal(isAllowedHuggingFaceHost("huggingface.co.attacker.example"), false);
  assert.equal(isAllowedHuggingFaceHost("attacker.example"), false);
});

test("rejects HTTP, credentials, custom ports and non-approved hosts", () => {
  for (const value of [
    "http://huggingface.co/file.glb",
    "https://user:pass@huggingface.co/file.glb",
    "https://huggingface.co:8443/file.glb",
    "https://127.0.0.1/private",
    "https://169.254.169.254/latest/meta-data",
    "https://attacker.example/file.glb"
  ]) {
    assert.throws(() => validateHuggingFaceFileUrl(value), error =>
      error.code === "HF_FILE_URL_BLOCKED");
  }
});

test("resolves relative Gradio file references against approved Space URL", () => {
  const url = validateHuggingFaceFileUrl(
    "/gradio_api/file=/tmp/gradio/model.glb",
    "https://tencent-hunyuan3d-2.hf.space"
  );
  assert.equal(url.href, "https://tencent-hunyuan3d-2.hf.space/gradio_api/file=/tmp/gradio/model.glb");
});

test("validates every redirect and blocks a redirect to private network addresses", async () => {
  const requested = [];
  const fetchImpl = async url => {
    requested.push(String(url));
    return new Response(null, {
      status: 302,
      headers: { location: "http://127.0.0.1/admin" }
    });
  };
  await assert.rejects(
    fetchHuggingFaceFile("https://huggingface.co/start.glb", { fetchImpl }),
    error => error.code === "HF_FILE_URL_BLOCKED"
  );
  assert.equal(requested.length, 1);
});

test("follows approved HTTPS redirects and enforces redirect ceiling", async () => {
  let calls = 0;
  const response = await fetchHuggingFaceFile("https://huggingface.co/start.glb", {
    fetchImpl: async () => {
      calls += 1;
      return calls === 1
        ? new Response(null, { status: 302, headers: { location: "https://cdn-lfs.huggingface.co/model.glb" } })
        : new Response("glTF", { status: 200 });
    }
  });
  assert.equal(response.status, 200);
  assert.equal(calls, 2);

  await assert.rejects(
    fetchHuggingFaceFile("https://huggingface.co/start.glb", {
      maxRedirects: 1,
      fetchImpl: async () => new Response(null, {
        status: 302,
        headers: { location: "https://cdn-lfs.huggingface.co/next" }
      })
    }),
    error => error.code === "HF_FILE_REDIRECT_LIMIT"
  );
});
