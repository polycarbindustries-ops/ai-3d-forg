import test from "node:test";
import assert from "node:assert/strict";
import { getVideoFrameSampleTimes, validateVideoFrameDimensions } from "../../www/js/procedural/videoFrameValidation.js";

test("video frame validation rejects missing and undersized dimensions", () => {
  assert.throws(() => validateVideoFrameDimensions(0, 0), /resolution/);
  assert.throws(() => validateVideoFrameDimensions(32, 100), /resolution/);
});

test("video frame dimensions are bounded to a safe maximum side", () => {
  assert.deepEqual(validateVideoFrameDimensions(1920, 1080), { width: 768, height: 432 });
});

test("video frame sample times stay inside the playable duration", () => {
  const times = getVideoFrameSampleTimes(10);
  assert.equal(times.length, 3);
  assert.ok(times.every(value => value >= 0 && value < 10));
  assert.throws(() => getVideoFrameSampleTimes(0), /duration/);
});
