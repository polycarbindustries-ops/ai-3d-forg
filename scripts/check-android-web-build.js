import { readFile } from "node:fs/promises";
import { validateMobileBuildConfig, validateMobileAssetBase, inspectHtmlAssetReferences, createAndroidPilotReport } from "../server/mobile/androidMobilePilot.js";

const config = JSON.parse(await readFile(new URL("../capacitor.config.json", import.meta.url), "utf8"));
const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
const report = createAndroidPilotReport({ config, assetBase: "./", html, distFiles: ["index.html"] });
const checks = [validateMobileBuildConfig(config), validateMobileAssetBase("./"), inspectHtmlAssetReferences(html)];
if (checks.some(check => !check.ok) || !report.ok) {
  process.stderr.write(JSON.stringify({ ...report, checks }, null, 2) + "\\n");
  process.exitCode = 1;
} else {
  process.stdout.write(JSON.stringify({ ...report, checks }, null, 2) + "\\n");
}
