import { readFile } from "node:fs/promises";
import { auditAndroidManifest } from "./androidManifestAudit.js";

const manifestPath = process.argv[2] || "android/app/src/main/AndroidManifest.xml";
try {
  const xml = await readFile(manifestPath, "utf8");
  const result = auditAndroidManifest(xml);
  process.stdout.write(JSON.stringify({ manifestPath, ...result }, null, 2) + "\n");
  if (!result.ok) process.exitCode = 1;
} catch (error) {
  process.stderr.write("Android manifest audit failed: " + error.message + "\n");
  process.exitCode = 1;
}
