import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("manual recovery workflow sends owner auth, logs exact Render replies and verifies running status", async () => {
  const workflow = await readFile(new URL("../../.github/workflows/titan-3d-auto-runner.yml", import.meta.url), "utf8");
  assert.match(workflow, /restart:\s*\n\s+description:/);
  assert.match(workflow, /TITAN_ACCESS_CODE:\s*\$\{\{ secrets\.TITAN_ACCESS_CODE \}\}/);
  assert.match(workflow, /"Authorization":\s*"Bearer "\s*\+\s*accessCode/);
  assert.match(workflow, /request\("POST", "\/api\/sprint\/bot\/recovery"/);
  assert.match(workflow, /request\("POST", "\/api\/sprint\/bot", \{ action: "start", restart: process\.env\.RESTART_SPRINT === "true" \}\)/);
  assert.match(workflow, /request\("GET", "\/api\/sprint\/bot"\)/);
  assert.match(workflow, /verified\.body\.status !== "running"/);
  assert.match(workflow, /console\.log\("\[Render HTTP\]"/);
  assert.match(workflow, /SPRINT_RESTART:\s*\$\{\{ github\.event\.inputs\.restart \|\| 'false' \}\}/);
});

test("continuous queue includes only the requested local validation chain", async () => {
  const queue = JSON.parse(await readFile(new URL("../../docs/sprint-queue.json", import.meta.url), "utf8"));
  const tasks = new Map(queue.tasks.map(task => [task.id, task.type]));
  for (const [id, type] of [
    ["glb-integrity-regression", "glb-integrity-tests"],
    ["pbr-material-safety", "pbr-material-safety-tests"],
    ["offline-queue-regression", "offline-queue-tests"],
    ["blueprint-regression", "blueprint-validation-tests"],
    ["production-build-regression", "production-build"]
  ]) assert.equal(tasks.get(id), type);
  assert.equal(queue.tasks.some(task => /provider|gpu|huggingface|groq|gemini|cloudflare/i.test(task.type)), false);
});
