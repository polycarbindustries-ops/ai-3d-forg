import test from "node:test";
import assert from "node:assert/strict";
import { createProceduralGlbWithProviderFallback } from "../../www/js/procedural/textTo3d.js";

class NodeFileReader {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onload?.();
    this.onloadend?.();
  }
}
globalThis.FileReader ||= NodeFileReader;

test("malformed and rate-limited provider payloads fall back to a valid PBR-safe local GLB", async () => {
  for (const [provider, response] of [
    ["groq", "{ definitely not json"],
    ["gemini", { error: { status: 429, message: "rate limit exceeded" } }],
    ["cloudflare", { schemaVersion: 1, mode: "text", prompt: "", shape: "unsupported", style: "bad", quality: "bad" }]
  ]) {
    const model = await createProceduralGlbWithProviderFallback(response, provider, "a small house");
    assert.ok(model.blob instanceof Blob);
    assert.equal(model.blob.type, "model/gltf-binary");
    assert.ok(model.blob.size > 20);
    assert.equal(model.stats.method, "offline-procedural-fallback");
    assert.ok(model.stats.meshes > 0);
    assert.equal(model.stats.doubleSided, true);
    URL.revokeObjectURL(model.url);
  }
});
