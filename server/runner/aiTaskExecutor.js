import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";

const DEFAULT_ROOTS = ["src", "server", "tests", "docs"];
const BLOCKED_NAMES = new Set([
  ".env", ".env.local", ".env.production", ".npmrc", ".pypirc",
  "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock",
  "credentials.json", "secrets.json"
]);
const BLOCKED_PARTS = new Set([".git", "node_modules", "dist", "build", ".titan-runner", "android", "ios"]);

function safeRelativePath(value, allowedRoots) {
  if (typeof value !== "string" || !value || value.includes("\\") || value.includes("\0") || isAbsolute(value)) {
    throw new Error("Proposal contains an invalid relative file path");
  }
  const parts = value.split("/");
  if (parts.some(part => !part || part === "." || part === "..")) throw new Error("Proposal path traversal is not allowed");
  if (!allowedRoots.includes(parts[0])) throw new Error("Proposal path is outside approved workspace roots");
  const leaf = parts.at(-1).toLowerCase();
  const protectedRunnerCode = parts[0] === "server" && parts[1] === "runner";
  if (parts.some(part => BLOCKED_PARTS.has(part)) || protectedRunnerCode || BLOCKED_NAMES.has(leaf) || leaf.startsWith(".env")) {
    throw new Error("Proposal targets a protected path");
  }
  return parts.join("/");
}

async function assertNoSymlinkPath(root, target) {
  const rel = relative(root, target);
  if (rel.startsWith(".." + sep) || rel === ".." || isAbsolute(rel)) throw new Error("Resolved path escapes workspace");
  let cursor = root;
  const parts = rel.split(sep);
  for (let i = 0; i < parts.length; i += 1) {
    cursor = resolve(cursor, parts[i]);
    try {
      const info = await lstat(cursor);
      if (info.isSymbolicLink()) throw new Error("Symbolic links are not allowed in agent write paths");
      if (i < parts.length - 1 && !info.isDirectory()) throw new Error("A parent path component is not a directory");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

export function validateFileProposal(proposal, {
  allowedRoots = DEFAULT_ROOTS,
  maxFiles = 10,
  maxFileBytes = 128 * 1024,
  maxTotalBytes = 512 * 1024
} = {}) {
  if (!proposal || !Array.isArray(proposal.files) || proposal.files.length < 1 || proposal.files.length > maxFiles) {
    throw new Error("Agent proposal must contain between 1 and " + maxFiles + " files");
  }
  const seen = new Set();
  let totalBytes = 0;
  const files = proposal.files.map(file => {
    const path = safeRelativePath(file?.path, allowedRoots);
    if (seen.has(path)) throw new Error("Proposal contains duplicate file paths");
    seen.add(path);
    if (typeof file.content !== "string") throw new Error("Every proposed file must have text content");
    const bytes = Buffer.byteLength(file.content, "utf8");
    if (bytes > maxFileBytes) throw new Error("A proposed file exceeds the per-file size limit");
    totalBytes += bytes;
    return { path, content: file.content, bytes };
  });
  if (totalBytes > maxTotalBytes) throw new Error("Proposal exceeds the total write size limit");
  if (typeof proposal.summary !== "string" || !proposal.summary.trim()) throw new Error("Agent proposal needs a concise summary");
  return { summary: proposal.summary.trim().slice(0, 500), files, totalBytes };
}

/**
 * Creates a provider-neutral coding executor. The model adapter is injected by
 * trusted host code; no provider, credentials, network access, or shell is
 * supplied by this module. Writes are restricted to a disposable workspace.
 */
export function createAiTaskExecutor({
  modelAdapter,
  workspaceRoot,
  allowedRoots = DEFAULT_ROOTS,
  maxFiles = 10,
  maxFileBytes = 128 * 1024,
  maxTotalBytes = 512 * 1024
}) {
  if (typeof modelAdapter !== "function") throw new Error("A trusted modelAdapter function is required");
  if (typeof workspaceRoot !== "string" || !workspaceRoot) throw new Error("A dedicated workspaceRoot is required");
  const root = resolve(workspaceRoot);

  return async function execute(task) {
    if (!task || !Number.isInteger(task.id) || typeof task.title !== "string" || !task.title.trim()) {
      throw new Error("A valid task id and title are required");
    }
    const rootInfo = await lstat(root);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) throw new Error("Workspace root must be an existing real directory, not a symbolic link");
    const proposal = await modelAdapter({
      task: { id: task.id, title: task.title, description: String(task.description ?? "").slice(0, 12000) },
      constraints: {
        allowedRoots: [...allowedRoots],
        maxFiles,
        maxFileBytes,
        maxTotalBytes,
        noSecrets: true,
        noExternalActions: true,
        noShellCommands: true,
        output: "Return { summary, files: [{ path, content }] } only"
      }
    });
    const validated = validateFileProposal(proposal, { allowedRoots, maxFiles, maxFileBytes, maxTotalBytes });

    // Validate every destination before making any change.
    const destinations = [];
    for (const file of validated.files) {
      const target = resolve(root, ...file.path.split("/"));
      await assertNoSymlinkPath(root, target);
      let previous = null;
      try {
        const info = await lstat(target);
        if (!info.isFile()) throw new Error("Agent may update regular files only");
        previous = await readFile(target);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      destinations.push({ target, content: file.content, previous });
    }

    const staged = [];
    try {
      for (const item of destinations) {
        await mkdir(dirname(item.target), { recursive: true });
        await assertNoSymlinkPath(root, item.target);
        const temp = item.target + ".titan-agent-" + randomBytes(6).toString("hex") + ".tmp";
        await writeFile(temp, item.content, { encoding: "utf8", flag: "wx", mode: 0o600 });
        staged.push({ ...item, temp });
      }
      const applied = [];
      try {
        for (const item of staged) {
          await rename(item.temp, item.target);
          applied.push(item);
        }
      } catch (error) {
        for (const item of applied.reverse()) {
          if (item.previous === null) await rm(item.target, { force: true });
          else await writeFile(item.target, item.previous, { mode: 0o600 });
        }
        throw error;
      }
    } finally {
      await Promise.all(staged.map(item => rm(item.temp, { force: true })));
    }

    return {
      passed: true,
      summary: validated.summary,
      evidence: { filesChanged: validated.files.map(file => file.path), totalBytes: validated.totalBytes, workspaceRoot: root, providerInvoked: true, externalActions: false }
    };
  };
}
