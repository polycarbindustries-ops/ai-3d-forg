import test from "node:test";
import assert from "node:assert/strict";
import { createSerialQueue } from "../../server/runner/serialQueue.js";

test("serial queue runs concurrent persistence requests in submission order", async () => {
  const enqueue = createSerialQueue();
  const order = [];
  let active = 0;
  let peak = 0;
  const jobs = [1, 2, 3, 4].map(id => enqueue(async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 3));
    order.push(id);
    active -= 1;
  }));
  await Promise.all(jobs);
  assert.deepEqual(order, [1, 2, 3, 4]);
  assert.equal(peak, 1);
});

test("a failed persistence operation is reported but does not block later writes", async () => {
  const enqueue = createSerialQueue();
  const order = [];
  await assert.rejects(() => enqueue(async () => { order.push("failed"); throw new Error("disk unavailable"); }), /disk unavailable/);
  await enqueue(async () => { order.push("recovered"); });
  assert.deepEqual(order, ["failed", "recovered"]);
});
