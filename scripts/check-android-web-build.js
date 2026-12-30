import { readFile, readdir, stat } from "node:fs/promises";
import { validateMobileBuildConfig, validateMobileAssetBase, inspectHtmlAssetReferences, createAndroidPilotReport } from "../server/mobile/androidMobilePilot.js";

const config = JSON.parse(await readFile(new URL("../capacitor.config.json", import.meta.url), "utf8"));
const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
const report = createAndroidPilotReport({ config, assetBase: "./", html, distFiles: ["index.html"] });
const requiredGameAssets = ["lion.glb", "snake.glb", "monkey.glb", "turtle.glb", "fox.glb", "rat.glb", "jungle_tree.glb", "wooden_dice.glb", "pedestal.glb"];
const assetDirectory = new URL("../dist/assets/jungle-ludo/", import.meta.url);
const gameEntry = new URL("../dist/jungle-ludo/index.html", import.meta.url);
const copiedAssets = await readdir(assetDirectory).catch(() => []);
const missingGameAssets = requiredGameAssets.filter(file => !copiedAssets.includes(file));
const gameEntryAvailable = await stat(gameEntry).then(file => file.isFile()).catch(() => false);
const gameAssetsCheck = { name: "jungle-ludo-static-assets", ok: missingGameAssets.length === 0 && gameEntryAvailable, available: requiredGameAssets.length - missingGameAssets.length, required: requiredGameAssets.length, missing: missingGameAssets, gameEntryAvailable };
const checks = [validateMobileBuildConfig(config), validateMobileAssetBase("./"), inspectHtmlAssetReferences(html), gameAssetsCheck];
if (checks.some(check => !check.ok) || !report.ok) {
  process.stderr.write(JSON.stringify({ ...report, checks }, null, 2) + "\\n");
  process.exitCode = 1;
} else {
  process.stdout.write(JSON.stringify({ ...report, checks }, null, 2) + "\\n");
}
