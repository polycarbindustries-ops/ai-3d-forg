import { appendFile } from "node:fs/promises";
import process from "node:process";

const PROTECTED_EXACT = new Set([
  "server/sprintBot.js",
  "package.json",
  "package-lock.json",
  "render.yaml"
]);

export function isAutoCodeBranch(headRef) {
  return typeof headRef === "string" &&
    /^auto-code\/[a-z0-9][a-z0-9-]{2,63}$/.test(headRef);
}

export function getProtectedPathReason(filePath) {
  if (typeof filePath !== "string" || !filePath.trim()) return "invalid path";
  const normalized = filePath.replaceAll("\\", "/").replace(/^\.\//, "");
  if (normalized.startsWith(".github/") || normalized === ".github") {
    return "GitHub Actions/configuration paths are protected";
  }
  if (PROTECTED_EXACT.has(normalized)) return "protected core configuration or Sprint Bot path";
  if (/(^|\/)(auth|security|polic(?:y|ies))([./_-]|$)/i.test(normalized)) {
    return "authentication/security policy path is protected";
  }
  return null;
}

export function evaluateAutoMergeEligibility({ headRef, changedFiles }) {
  if (!isAutoCodeBranch(headRef)) {
    return { eligible: false, reason: "PR head branch is not an approved auto-code/* branch" };
  }
  if (!Array.isArray(changedFiles) || changedFiles.length === 0) {
    return { eligible: false, reason: "changed-file list is empty or invalid" };
  }
  const blocked = changedFiles
    .map(file => ({ file, reason: getProtectedPathReason(file) }))
    .filter(item => item.reason);
  if (blocked.length) {
    return {
      eligible: false,
      reason: "PR touches protected paths",
      blocked
    };
  }
  return { eligible: true, reason: "branch and changed paths passed the safety guard" };
}

async function main() {
  const headRef = process.env.PR_HEAD_REF || "";
  const changedFiles = (process.env.PR_CHANGED_FILES || "")
    .split("\n")
    .map(value => value.trim())
    .filter(Boolean);
  const result = evaluateAutoMergeEligibility({ headRef, changedFiles });
  console.log(`AUTO-MERGE GUARD: ${result.reason}`);
  if (result.blocked) {
    for (const item of result.blocked) {
      console.error(`AUTO-MERGE BLOCKED: ${item.file} — ${item.reason}`);
    }
  }
  const output = process.env.GITHUB_OUTPUT;
  if (output) {
    await appendFile(output, `eligible=${result.eligible ? "true" : "false"}\n`, "utf8");
  }
  if (!result.eligible) process.exitCode = 1;
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  main().catch(error => {
    console.error(`AUTO-MERGE GUARD ERROR: ${error.message}`);
    process.exitCode = 1;
  });
}
