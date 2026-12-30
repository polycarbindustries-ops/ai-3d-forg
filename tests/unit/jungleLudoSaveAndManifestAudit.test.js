import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import policy from "../../config/android-manifest-policy.json" with { type: "json" };
import { auditAndroidManifest } from "../../scripts/androidManifestAudit.js";
import { createGame } from "../../www/js/jungleLudo/gameEngine.js";
import { createJungleLudoSaveStore } from "../../www/js/jungleLudo/gameSaveStore.js";
import { serializeGameState } from "../../www/js/jungleLudo/gameStateCodec.js";

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key) };
}

test("jl-088 save store round-trips a validated game snapshot and clears both slots", () => {
  const local = storage();
  const game = createGame({ seed: 77 });
  const store = createJungleLudoSaveStore(local, { now: () => 1234 });
  assert.deepEqual(store.save(game), { schemaVersion: 1, savedAt: 1234 });
  assert.deepEqual(store.load().game, game);
  assert.equal(store.load().recoveredFromStaging, false);
  store.clear();
  assert.equal(store.load(), null);
});

test("jl-088 save store recovers the newest valid staged snapshot after a partial write", () => {
  const local = storage();
  let time = 10;
  const store = createJungleLudoSaveStore(local, { now: () => time });
  const older = createGame({ seed: 11 });
  store.save(older);
  time = 20;
  const newer = createGame({ seed: 12 });
  const encoded = JSON.stringify({
    schemaVersion: 1, savedAt: time,
    serializedState: serializeGameState(newer)
  });
  local.setItem("jungle-ludo-save.staging", encoded);
  assert.deepEqual(store.load().game, newer);
  assert.equal(store.load().recoveredFromStaging, true);
});

test("jl-092 manifest audit accepts only the minimal network capability set", () => {
  const xml = '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/><application android:usesCleartextTraffic="false"/></manifest>';
  const result = auditAndroidManifest(xml);
  assert.equal(result.ok, true);
  assert.deepEqual(result.permissions.sort(), [
    "android.permission.ACCESS_NETWORK_STATE", "android.permission.INTERNET"
  ]);
  assert.deepEqual(policy.requiredPermissions, ["android.permission.INTERNET"]);
});

test("jl-092 manifest audit rejects sensitive, unknown, duplicate and cleartext capabilities", () => {
  const xml = '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.CAMERA"/><uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.FAKE"/><application android:usesCleartextTraffic="true"/></manifest>';
  const result = auditAndroidManifest(xml);
  assert.equal(result.ok, false);
  assert.ok(result.forbiddenFound.includes("android.permission.CAMERA"));
  assert.ok(result.unexpected.includes("android.permission.FAKE"));
  assert.ok(result.duplicates.includes("android.permission.INTERNET"));
  assert.equal(result.cleartextEnabled, true);
});

test("jl-092 manifest audit fails when required network access is missing", () => {
  const result = auditAndroidManifest('<manifest><application/></manifest>');
  assert.deepEqual(result.missingRequired, policy.requiredPermissions);
  assert.equal(result.ok, false);
});

test("jl-092 Android manifest audit CLI is documented and source-controlled", async () => {
  const docs = await readFile(new URL("../../docs/jungle-ludo/CRASH_SAFE_SAVE_RESUME.md", import.meta.url), "utf8");
  assert.match(docs, /check-android-manifest\.js/);
  assert.match(docs, /no camera, microphone, location or contacts permissions/i);
});
