import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createAiTaskExecutor, validateFileProposal } from "../../server/runner/aiTaskExecutor.js";

test("proposal validator accepts bounded text files under approved roots", () => {
  const result = validateFileProposal({ summary: "Add a safe module", files: [{ path: "server/example.js", content: "export const ok = true;" }] });
  assert.equal(result.files.length, 1);
  assert.equal(result.totalBytes, Buffer.byteLength("export const ok = true;"));
});

test("proposal validator rejects traversal, protected files, duplicate paths and oversize content", () => {
  const bad = [
    { summary: "x", files: [{ path: "../escape.js", content: "x" }] },
    { summary: "x", files: [{ path: "server/package.json", content: "{}" }] },
    { summary: "x", files: [{ path: "server/.env.development", content: "SECRET=x" }] },
    { summary: "x", files: [{ path: "server/runner/worker.js", content: "unsafe" }] },
    { summary: "x", files: [{ path: "server/a.js", content: "x" }, { path: "server/a.js", content: "y" }] },
    { summary: "x", files: [{ path: "server/a.js", content: "12345" }] }
  ];
  for (let i = 0; i < bad.length; i++) {
    assert.throws(() => validateFileProposal(bad[i], { maxFileBytes: 4 }));
  }
});

test("executor writes only validated files in the dedicated workspace", async t => {
  const root = await mkdtemp(join(tmpdir(), "titan-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const execute = createAiTaskExecutor({
    workspaceRoot: root,
    modelAdapter: async () => ({ summary: "Create a small test module", files: [{ path: "server/generated.js", content: "export const value = 42;\n" }] })
  });
  const result = await execute({ id: 7, title: "Create test module" });
  assert.equal(result.passed, true);
  assert.equal(await readFile(join(root, "server/generated.js"), "utf8"), "export const value = 42;\n");
  assert.equal(result.evidence.externalActions, false);
});

test("executor rejects unsafe proposals before changing any file", async t => {
  const root = await mkdtemp(join(tmpdir(), "titan-agent-reject-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "server"));
  await writeFile(join(root, "server/keep.js"), "original");
  const execute = createAiTaskExecutor({
    workspaceRoot: root,
    modelAdapter: async () => ({ summary: "Unsafe", files: [
      { path: "server/new.js", content: "new" },
      { path: "../../outside.js", content: "bad" }
    ] })
  });
  await assert.rejects(() => execute({ id: 8, title: "Unsafe proposal" }), /traversal|approved workspace roots/);
  assert.equal(await readFile(join(root, "server/keep.js"), "utf8"), "original");
  await assert.rejects(() => readFile(join(root, "server/new.js"), "utf8"), { code: "ENOENT" });
});

test("executor refuses symbolic-link destinations", async t => {
  const root = await mkdtemp(join(tmpdir(), "titan-agent-link-"));
  const outside = await mkdtemp(join(tmpdir(), "titan-agent-outside-"));
  t.after(async () => { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); });
  await mkdir(join(root, "server"));
  await writeFile(join(outside, "secret.txt"), "do not touch");
  const { symlink } = await import("node:fs/promises");
  await symlink(outside, join(root, "server/external"));
  const execute = createAiTaskExecutor({
    workspaceRoot: root,
    modelAdapter: async () => ({ summary: "Try symlink", files: [{ path: "server/external/secret.txt", content: "overwrite" }] })
  });
  await assert.rejects(() => execute({ id: 9, title: "Symlink test" }), /Symbolic links/);
  assert.equal(await readFile(join(outside, "secret.txt"), "utf8"), "do not touch");
});

test("executor rejects a symbolic-link workspace root", async t => {
  const parent = await mkdtemp(join(tmpdir(), "titan-agent-root-"));
  const actual = join(parent, "actual");
  const alias = join(parent, "alias");
  await mkdir(actual);
  const { symlink } = await import("node:fs/promises");
  await symlink(actual, alias);
  t.after(() => rm(parent, { recursive: true, force: true }));
  const execute = createAiTaskExecutor({
    workspaceRoot: alias,
    modelAdapter: async () => ({ summary: "Should not write", files: [{ path: "server/file.js", content: "x" }] })
  });
  await assert.rejects(() => execute({ id: 10, title: "Reject symlink root" }), /Workspace root/);
});
