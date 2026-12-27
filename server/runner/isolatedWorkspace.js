import { spawnSync } from "node:child_process";
import { lstat, mkdir, mkdtemp, realpath, rm, writeFile, chmod, rename } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const SHA = /^[a-f0-9]{40}$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DEFAULT_MAX_FILES = 10000;
const DEFAULT_MAX_FILE_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 128 * 1024 * 1024;

function git(repo, args, { encoding = "utf8", maxBuffer = 16 * 1024 * 1024 } = {}) {
  const result = spawnSync("git", ["-c", "core.quotepath=false", ...args], {
    cwd: repo, encoding, shell: false, windowsHide: true,
    timeout: 30000, maxBuffer
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error("Git operation failed (" + args[0] + "): " + String(result.stderr ?? "").slice(-1000));
  }
  return result.stdout;
}

function assertContained(parent, target) {
  const rel = relative(parent, target);
  if (!rel || rel === "." || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) {
    throw new Error("Workspace path must be a new child of the approved workspace parent");
  }
}

function validateTreePath(path) {
  if (typeof path !== "string" || !path || path.includes("\\") || path.includes("\0") || isAbsolute(path)) {
    throw new Error("Repository contains an unsafe path");
  }
  const parts = path.split("/");
  if (parts.some(part => !part || part === "." || part === "..")) throw new Error("Repository contains a path traversal entry");
  if (parts.some(part => part === ".git" || part === "node_modules" || part === ".titan-runner")) {
    throw new Error("Repository contains a protected workspace path");
  }
  return parts;
}

/**
 * Builds a disposable source snapshot from Git blobs without checking out files.
 * This intentionally avoids checkout hooks, smudge filters, submodules and symlinks.
 * It never executes repository-provided scripts or invokes a shell.
 */
export async function createIsolatedWorkspace({
  repositoryRoot,
  workspaceParent,
  taskId,
  baseCommit,
  maxFiles = DEFAULT_MAX_FILES,
  maxFileBytes = DEFAULT_MAX_FILE_BYTES,
  maxTotalBytes = DEFAULT_MAX_TOTAL_BYTES
}) {
  if (!ID.test(String(taskId))) throw new Error("taskId must be a short lowercase identifier");
  if (!SHA.test(String(baseCommit))) throw new Error("baseCommit must be a full 40-character commit SHA");
  if (!Number.isInteger(maxFiles) || maxFiles < 1 || maxFiles > DEFAULT_MAX_FILES) throw new Error("Invalid maxFiles limit");
  if (!Number.isInteger(maxFileBytes) || maxFileBytes < 1 || maxFileBytes > DEFAULT_MAX_TOTAL_BYTES) throw new Error("Invalid maxFileBytes limit");
  if (!Number.isInteger(maxTotalBytes) || maxTotalBytes < maxFileBytes || maxTotalBytes > 512 * 1024 * 1024) throw new Error("Invalid maxTotalBytes limit");

  const repoInputInfo = await lstat(repositoryRoot);
  const parentInputInfo = await lstat(workspaceParent);
  if (repoInputInfo.isSymbolicLink() || parentInputInfo.isSymbolicLink()) throw new Error("Repository and workspace parent paths cannot be symbolic links");
  const repo = await realpath(repositoryRoot);
  const parent = await realpath(workspaceParent);
  const repoInfo = await lstat(repo);
  const parentInfo = await lstat(parent);
  if (!repoInfo.isDirectory() || repoInfo.isSymbolicLink() || !parentInfo.isDirectory() || parentInfo.isSymbolicLink()) {
    throw new Error("Repository and workspace parent must be real directories");
  }
  const parentFromRepo = relative(repo, parent);
  if (parentFromRepo === "." || (!parentFromRepo.startsWith(".." + sep) && parentFromRepo !== ".." && !isAbsolute(parentFromRepo))) {
    throw new Error("Workspace parent must be outside the source repository");
  }

  const top = git(repo, ["rev-parse", "--show-toplevel"]).trim();
  if (await realpath(top) !== repo) throw new Error("repositoryRoot must be the Git repository root");
  git(repo, ["cat-file", "-e", baseCommit + "^{commit}"]);

  const workspace = resolve(parent, "task-" + taskId);
  assertContained(parent, workspace);
  try {
    await lstat(workspace);
    throw new Error("Workspace already exists; refusing to overwrite it");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const temp = await mkdtemp(join(parent, ".titan-workspace-"));
  let totalBytes = 0;
  let count = 0;
  try {
    const listing = git(repo, ["ls-tree", "-r", "-z", "--full-tree", baseCommit], { maxBuffer: 32 * 1024 * 1024 });
    const records = listing.split("\0").filter(Boolean);
    if (records.length > maxFiles) throw new Error("Repository snapshot exceeds maxFiles");
    for (const record of records) {
      const tab = record.indexOf("\t");
      if (tab < 0) throw new Error("Git tree returned a malformed entry");
      const metadata = record.slice(0, tab).split(" ");
      const path = record.slice(tab + 1);
      const [mode, type, objectId] = metadata;
      const parts = validateTreePath(path);
      if (type !== "blob" || !["100644", "100755"].includes(mode) || !/^[a-f0-9]{40}$/i.test(objectId)) {
        throw new Error("Snapshot contains a symlink, submodule, or unsupported Git entry: " + path);
      }
      let content;
      try {
        content = git(repo, ["cat-file", "blob", objectId], { encoding: "buffer", maxBuffer: maxFileBytes + 1 });
      } catch (error) {
        if (error.code === "ENOBUFS") throw new Error("Snapshot file exceeds per-file size limit: " + path);
        throw error;
      }
      if (content.length > maxFileBytes) throw new Error("Snapshot file exceeds per-file size limit: " + path);
      totalBytes += content.length;
      if (totalBytes > maxTotalBytes) throw new Error("Snapshot exceeds total byte limit");
      const target = resolve(temp, ...parts);
      assertContained(temp, target);
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      await writeFile(target, content, { flag: "wx", mode: mode === "100755" ? 0o700 : 0o600 });
      if (mode === "100755") await chmod(target, 0o700);
      count += 1;
    }
    await rename(temp, workspace);
    return {
      workspacePath: workspace,
      taskId,
      baseCommit: baseCommit.toLowerCase(),
      files: count,
      bytes: totalBytes,
      source: "git-blob-snapshot",
      hooksExecuted: false,
      filtersExecuted: false,
      symlinksAllowed: false
    };
  } catch (error) {
    await rm(temp, { recursive: true, force: true });
    throw error;
  }
}

export async function removeIsolatedWorkspace({ workspaceParent, workspacePath }) {
  const parent = await realpath(workspaceParent);
  const target = resolve(workspacePath);
  assertContained(parent, target);
  if (basename(target).startsWith(".titan-workspace-")) throw new Error("Temporary staging directories cannot be removed through this API");
  const info = await lstat(target);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Workspace must be a real directory");
  await rm(target, { recursive: true, force: true });
  return { removed: true, workspacePath: target };
}
