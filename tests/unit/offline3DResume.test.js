import test from "node:test";
import assert from "node:assert/strict";
import { queueRetryDelayMs, create3DResumeCoordinator, nextQueueRetryDelayMs } from "../../www/js/offline3DResume.js";

function target() {
  const listeners = new Map();
  return {
    visibilityState: "hidden",
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name) { listeners.delete(name); },
    emit(name, value) { listeners.get(name)?.(value); },
    listeners
  };
}

test("retry schedule grows exponentially and caps at five minutes", () => {
  assert.deepEqual([0,1,2,3,10].map(n => queueRetryDelayMs(n)), [10000,20000,40000,80000,300000]);
  assert.equal(queueRetryDelayMs(10), 300000);
});

test("retry jitter remains bounded and deterministic when random is injected", () => {
  assert.equal(queueRetryDelayMs(2, { jitter: 0.2, random: () => 0 }), 32000);
  assert.equal(queueRetryDelayMs(2, { jitter: 0.2, random: () => 1 }), 48000);
});

test("online, visible and Capacitor resume events trigger the queue runner", async () => {
  const win = target(), doc = target(), calls = [];
  const coordinator = create3DResumeCoordinator({ windowTarget: win, documentTarget: doc, onResume: async source => calls.push(source), startupDelayMs: 60_000 });
  win.emit("online");
  await new Promise(resolve => setTimeout(resolve, 0));
  doc.visibilityState = "visible";
  doc.emit("visibilitychange");
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls, ["online", "visible"]);
  coordinator.dispose();
});

test("concurrent resume events coalesce into one active run", async () => {
  const win = target(), doc = target();
  let calls = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  const coordinator = create3DResumeCoordinator({ windowTarget: win, documentTarget: doc, onResume: async () => { calls++; await gate; }, startupDelayMs: 60_000 });
  const first = coordinator.trigger("online");
  const second = coordinator.trigger("visible");
  await Promise.resolve();
  assert.equal(calls, 1);
  release();
  await Promise.all([first, second]);
  coordinator.dispose();
});

test("disposed coordinator ignores later resume events", async () => {
  const win = target(), doc = target(); let calls = 0;
  const coordinator = create3DResumeCoordinator({ windowTarget: win, documentTarget: doc, onResume: async () => { calls++; }, startupDelayMs: 60_000 });
  coordinator.dispose();
  win.emit("online");
  await Promise.resolve();
  assert.equal(calls, 0);
});

test("Capacitor appStateChange resumes queued work and listener is removed on dispose", async () => {
  const win = target(), doc = target(), calls = [];
  let callback = null, removed = false;
  const capacitorApp = {
    async addListener(name, fn) {
      assert.equal(name, "appStateChange");
      callback = fn;
      return { remove() { removed = true; } };
    }
  };
  const coordinator = create3DResumeCoordinator({
    windowTarget: win, documentTarget: doc, capacitorApp,
    onResume: async source => calls.push(source), startupDelayMs: 60_000
  });
  await new Promise(resolve => setTimeout(resolve, 0));
  callback?.({ isActive: true });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls, ["capacitor-resume"]);
  coordinator.dispose();
  assert.equal(removed, true);
});

test("next offline retry delay selects the earliest persisted image job", () => {
  const now = 1000;
  const jobs = [
    { file: {}, nextAttemptAt: 5000 },
    { file: {}, nextAttemptAt: 3000 },
    { file: null, nextAttemptAt: 1500 },
    { file: {}, nextAttemptAt: 0 }
  ];
  assert.equal(nextQueueRetryDelayMs(jobs, now), 2000);
  assert.equal(nextQueueRetryDelayMs([], now), null);
});
