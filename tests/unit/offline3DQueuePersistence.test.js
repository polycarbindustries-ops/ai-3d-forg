import test from "node:test";
import assert from "node:assert/strict";
import { enqueue3DJob, listQueued3DJobs, updateQueued3DJob, removeQueued3DJob } from "../../www/js/localFirstStore.js";

function installMemoryStorage(t) {
  const original = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  t.after(() => { if (original === undefined) delete globalThis.localStorage; else globalThis.localStorage = original; });
}

test("3D jobs persist and restore their Blob from localStorage when IndexedDB is unavailable", async t => {
  installMemoryStorage(t);
  const file = new Blob(["offline-image-payload"], { type: "image/png" });
  const queued = await enqueue3DJob(file, { name: "offline.png", id: "offline-job-0001" });
  assert.equal(queued.storage, "localstorage");
  const [restored] = await listQueued3DJobs();
  assert.equal(restored.id, queued.id);
  assert.equal(restored.file.type, "image/png");
  assert.equal(await restored.file.text(), "offline-image-payload");
});

test("3D queue retry metadata survives a storage reload", async t => {
  installMemoryStorage(t);
  await enqueue3DJob(new Blob(["retry-me"], { type: "image/jpeg" }), { id: "offline-job-0002" });
  assert.equal(await updateQueued3DJob("offline-job-0002", { attempts: 3, nextAttemptAt: 123456 }), true);
  const [restored] = await listQueued3DJobs();
  assert.equal(restored.attempts, 3);
  assert.equal(restored.nextAttemptAt, 123456);
});

test("3D queue removes completed jobs from fallback storage", async t => {
  installMemoryStorage(t);
  await enqueue3DJob(new Blob(["done"], { type: "image/webp" }), { id: "offline-job-0003" });
  assert.equal(await removeQueued3DJob("offline-job-0003"), true);
  assert.deepEqual(await listQueued3DJobs(), []);
});
