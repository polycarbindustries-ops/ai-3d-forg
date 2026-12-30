import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const root = new URL("../../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const config = JSON.parse(await read("capacitor.config.json"));
const apk = await read(".github/workflows/titan-android-debug-apk.yml");
const general = await read(".github/workflows/android-build.yml");
const pawnTests = await read("tests/unit/jungleLudoPawns.test.js");
const codec = await read("www/js/jungleLudo/gameStateCodec.js");

test("jl-086 low-end scene profile caps pixel ratio and disables shadows", async () => {
  const scene = await read("www/js/jungleLudo/sceneConfig.js");
  assert.match(scene, /shadows:\s*false/); assert.match(scene, /pixelRatioCap:\s*1/);
});
test("jl-087 nine GLBs have per-file and combined mobile byte budgets", () => {
  assert.match(pawnTests, /all nine shipped Jungle Ludo GLBs pass mobile size and binary integrity budgets/);
  assert.match(pawnTests, /256 \* 1024/); assert.match(pawnTests, /1024 \* 1024/);
});
test("jl-091 Capacitor config is HTTPS-only with relative web output", () => {
  assert.equal(config.appId, "com.polycarb.ai3dforge"); assert.equal(config.appName, "AI 3D FORGE");
  assert.equal(config.webDir, "dist"); assert.equal(config.server.androidScheme, "https");
  assert.equal(config.android.allowMixedContent, false);
});
test("jl-093 and jl-095 APK upload uses stable name and fails if missing", () => {
  assert.match(apk, /actions\/upload-artifact@v4/); assert.match(apk, /name:\s*titan-brain-v50-debug-apk/);
  assert.match(apk, /app-debug\.apk/); assert.match(apk, /if-no-files-found:\s*error/); assert.match(apk, /retention-days:\s*7/);
});
test("jl-094 debug build does not configure release signing or secrets", () => {
  assert.match(apk, /assembleDebug/); assert.doesNotMatch(apk + general, /signingConfig|KEYSTORE_PASSWORD|keystoreBase64/i);
});
test("jl-096 Android workflow separates web, toolchain, sync, build and upload", () => {
  for (const pattern of [/setup-node@v4/,/setup-java@v4/,/npm run check:android-web/,/npx cap sync android/,/working-directory:\s*android/,/assembleDebug/,/upload-artifact@v4/]) assert.match(apk, pattern);
});
test("jl-097 debug workflow is read-only and cannot push to main", () => {
  assert.match(apk, /permissions:\s*\n\s*contents:\s*read/);
  assert.doesNotMatch(apk, /contents:\s*write|git push|gh pr merge|refs\/heads\/main/i);
});
test("jl-098 release version policy is documented as monotonic semantic versioning", async () => {
  const policy = await read("docs/jungle-ludo/ANDROID_RELEASE_READINESS.md");
  assert.match(policy, /monotonically increasing Android versionCode/); assert.match(policy, /MAJOR\.MINOR\.PATCH/);
});
test("jl-088 codec is versioned and strict but durable persistence is not claimed", () => {
  assert.match(codec, /GAME_STATE_SCHEMA_VERSION = 1/); assert.match(codec, /Unsupported game state schema version/);
  assert.match(codec, /contains unsupported fields/); assert.doesNotMatch(codec, /localStorage|indexedDB|writeFile/);
});
test("jl-089, 090, 091, 093–100 readiness procedures are documented", async () => {
  const policy = await read("docs/jungle-ludo/ANDROID_RELEASE_READINESS.md");
  for (const id of ["jl-089","jl-090","jl-091","jl-093","jl-094","jl-095","jl-096","jl-097","jl-098","jl-099","jl-100"]) assert.match(policy, new RegExp(id));
  assert.match(policy, /physical Android/); assert.match(policy, /Play internal testing checklist/);
});
