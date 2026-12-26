import test from "node:test";
import assert from "node:assert/strict";
import { inspectUploadedImage } from "../../server/security/uploadInspection.js";

const now = 1_800_000_000_000;
const png = () => Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const cleanScanner = async ({ sha256 }) => ({ sha256, verdict: "clean", engine: "TestScanner", version: "1.0", scannedAt: now });

test("accepts only signature-matching images with fresh clean scanner evidence", async () => {
  const result = await inspectUploadedImage({ bytes: png(), declaredMime: "image/png", scanner: { scan: cleanScanner }, now });
  assert.equal(result.accepted, true);
  assert.equal(result.state, "inspection-passed");
  assert.equal(result.executionAllowed, false);
  assert.equal(result.sha256.length, 64);
});

test("quarantines missing scanner, scanner failures and infected content", async () => {
  assert.equal((await inspectUploadedImage({ bytes: png(), declaredMime: "image/png", now })).reason, "trusted-malware-scanner-unavailable");
  assert.equal((await inspectUploadedImage({ bytes: png(), declaredMime: "image/png", scanner: { scan: async () => { throw new Error("offline"); } }, now })).reason, "malware-scan-failed");
  const infected = await inspectUploadedImage({
    bytes: png(), declaredMime: "image/png", now,
    scanner: { scan: async ({ sha256 }) => ({ sha256, verdict: "infected", engine: "TestScanner", version: "1", scannedAt: now }) }
  });
  assert.equal(infected.state, "quarantined");
  assert.equal(infected.reason, "malware-detected");
});

test("rejects MIME spoofing, unsupported formats and oversized uploads", async () => {
  const scanner = { scan: cleanScanner };
  assert.equal((await inspectUploadedImage({ bytes: Buffer.from("<svg/>"), declaredMime: "image/png", scanner, now })).reason, "mime-signature-mismatch");
  assert.equal((await inspectUploadedImage({ bytes: png(), declaredMime: "image/svg+xml", scanner, now })).reason, "mime-signature-mismatch");
  assert.equal((await inspectUploadedImage({ bytes: Buffer.alloc(1025, 1), declaredMime: "image/png", scanner, maxBytes: 1024, now })).reason, "upload-size-exceeded");
});

test("rejects mismatched, stale, future-dated or malformed scanner evidence", async () => {
  const cases = [
    async () => ({ sha256: "0".repeat(64), verdict: "clean", engine: "scanner", version: "1", scannedAt: now }),
    async ({ sha256 }) => ({ sha256, verdict: "clean", engine: "scanner", version: "1", scannedAt: now - 11 * 60 * 1000 }),
    async ({ sha256 }) => ({ sha256, verdict: "clean", engine: "scanner", version: "1", scannedAt: now + 1 }),
    async ({ sha256 }) => ({ sha256, verdict: "clean", engine: "", version: "1", scannedAt: now })
  ];
  for (const scan of cases) {
    const result = await inspectUploadedImage({ bytes: png(), declaredMime: "image/png", scanner: { scan }, now });
    assert.equal(result.reason, "scanner-evidence-invalid-or-stale");
  }
});

test("rejects missing bytes and invalid policy bounds", async () => {
  assert.equal((await inspectUploadedImage({ bytes: null, declaredMime: "image/png", now })).reason, "upload-bytes-missing");
  await assert.rejects(inspectUploadedImage({ bytes: png(), declaredMime: "image/png", maxBytes: 99999999, now }), /Upload size policy/);
});
