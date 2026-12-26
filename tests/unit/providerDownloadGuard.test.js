import test from "node:test";
import assert from "node:assert/strict";
import { downloadProviderFile, isPublicAddress, validateProviderUrl } from "../../server/security/providerDownloadGuard.js";

test("provider URL policy accepts HTTPS on approved provider domains", () => {
  assert.equal(validateProviderUrl("https://demo.hf.space/gradio_api/file=x").hostname, "demo.hf.space");
  assert.equal(validateProviderUrl("https://cdn-lfs.huggingface.co/model.glb").hostname, "cdn-lfs.huggingface.co");
});

test("provider URL policy rejects non-HTTPS, credentials, ports, IPs and unapproved hosts", () => {
  for (const url of [
    "http://demo.hf.space/file",
    "https://user:pass@demo.hf.space/file",
    "https://demo.hf.space:8443/file",
    "https://127.0.0.1/file",
    "https://localhost/file",
    "https://hf.space.evil.example/file",
    "https://evil-hf.space/file"
  ]) assert.throws(() => validateProviderUrl(url));
});

test("public IP check rejects private, loopback, link-local and reserved addresses", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.2", "169.254.1.1", "100.64.0.1", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("download rejects DNS answers containing any non-public address", async () => {
  await assert.rejects(
    downloadProviderFile("https://demo.hf.space/model.glb", {
      lookup: async () => [{ address: "8.8.8.8", family: 4 }, { address: "127.0.0.1", family: 4 }],
      transport: async () => { throw new Error("transport must not run"); }
    }),
    /non-public/
  );
});

test("download manually follows only bounded, revalidated redirects and never forwards token", async () => {
  const calls = [];
  const result = await downloadProviderFile("https://demo.hf.space/start", {
    token: "test-token",
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    transport: async (url, address, options) => {
      calls.push({ url: url.toString(), address, headers: options.headers });
      if (calls.length === 1) return { statusCode: 302, headers: { location: "https://cdn-lfs.huggingface.co/model.glb" }, body: Buffer.alloc(0) };
      return { statusCode: 200, headers: {}, body: Buffer.from("glTFmodel") };
    }
  });
  assert.equal(result.toString(), "glTFmodel");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers.Authorization, "Bearer test-token");
  assert.equal(calls[1].headers.Authorization, undefined);
});

test("download rejects redirects to untrusted destinations and excessive redirects", async () => {
  await assert.rejects(downloadProviderFile("https://demo.hf.space/start", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    transport: async () => ({ statusCode: 302, headers: { location: "http://127.0.0.1/admin" }, body: Buffer.alloc(0) })
  }), /standard HTTPS|allowlisted/);

  await assert.rejects(downloadProviderFile("https://demo.hf.space/start", {
    maxRedirects: 1,
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    transport: async () => ({ statusCode: 302, headers: { location: "/again" }, body: Buffer.alloc(0) })
  }), /redirect limit/);
});

test("download enforces response size and non-empty body", async () => {
  const common = { lookup: async () => [{ address: "8.8.8.8", family: 4 }], transport: async () => ({ statusCode: 200, headers: {}, body: Buffer.from("12345") }) };
  await assert.rejects(downloadProviderFile("https://demo.hf.space/file", { ...common, maxBytes: 4 }), /size limit/);
  await assert.rejects(downloadProviderFile("https://demo.hf.space/file", { ...common, transport: async () => ({ statusCode: 200, headers: {}, body: Buffer.alloc(0) }) }), /empty model/);
});
