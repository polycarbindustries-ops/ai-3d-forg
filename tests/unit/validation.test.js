import test from "node:test";
import assert from "node:assert/strict";
import {
  parseImageBlob,
  isQuotaOrSwitchableError,
  isValidGlbBuffer
} from "../../server/lib/validation.js";
import { validGlb, invalidGlb } from "../fixtures/glbFixtures.js";

test("image parser accepts PNG/JPEG/WEBP data URLs", () => {
  for (const mime of ["image/png", "image/jpeg", "image/webp"]) {
    const result = parseImageBlob({ image: `data:${mime};base64,AA==` });
    assert.ok(result.blob instanceof Blob);
    assert.equal(result.blob.type, mime);
  }
});

test("image parser rejects missing, unsupported and malformed data URLs", () => {
  assert.ok(parseImageBlob({}).error);
  assert.ok(parseImageBlob({ image: "data:image/gif;base64,AA==" }).error);
  assert.ok(parseImageBlob({ image: "not-a-data-url" }).error);
});

test("fallback classifier only recognizes quota/rate-limit categories", () => {
  assert.equal(isQuotaOrSwitchableError("ZeroGPU quota reached"), true);
  assert.equal(isQuotaOrSwitchableError("HTTP 429 rate limit"), true);
  assert.equal(isQuotaOrSwitchableError("unexpected programming error"), false);
});

test("GLB validator accepts the valid fixture and rejects invalid bytes", () => {
  assert.equal(isValidGlbBuffer(validGlb), true);
  assert.equal(isValidGlbBuffer(invalidGlb), false);
  assert.equal(isValidGlbBuffer(Buffer.alloc(4)), false);
});

test("image parser rejects payloads larger than the 7 MB limit", () => {
  const oversized = Buffer.alloc(7 * 1024 * 1024 + 1).toString("base64");
  assert.ok(parseImageBlob({ image: `data:image/png;base64,${oversized}` }).error);
});
