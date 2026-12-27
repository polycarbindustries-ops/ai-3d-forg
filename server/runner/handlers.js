import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

async function unitTestFiles(directory = "tests/unit") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await unitTestFiles(path));
    else if (entry.isFile() && entry.name.endsWith(".test.js")) files.push(path);
  }
  return files.sort();
}

function runFixed(command, args, label) {
  const result = spawnSync(command, args, { cwd: process.cwd(), encoding: "utf8", timeout: 10 * 60 * 1000, maxBuffer: 8 * 1024 * 1024, shell: false });
  const evidence = { command: [command, ...args].join(" "), exitCode: result.status, signal: result.signal ?? null, stdoutTail: String(result.stdout ?? "").slice(-4000), stderrTail: String(result.stderr ?? "").slice(-4000) };
  if (result.error) evidence.error = result.error.message;
  return { passed: result.status === 0 && !result.error, summary: label, evidence };
}

export const approvedHandlers = Object.freeze({
  "repo.unit-tests": async () => {
    const files = await unitTestFiles();
    if (!files.length) return { passed: false, summary: "No unit test files found" };
    return runFixed(process.execPath, ["--test", ...files], "Unit tests (" + files.length + " files)");
  },
  "repo.build": async () => runFixed("npm", ["run", "build"], "Vite production build"),
  "repo.runner-tests": async () => runFixed(process.execPath, ["--test", "tests/unit/secureTaskRunner.test.js", "tests/unit/durableWorker.test.js"], "Runner test suite")
});

export function registeredHandlerNames() {
  return Object.keys(approvedHandlers);
}
