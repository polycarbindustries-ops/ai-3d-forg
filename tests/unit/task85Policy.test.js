import test from "node:test";import assert from "node:assert/strict";
import { decomposeTask } from "../../server/agent/task85Policy.js";
// Task 85: ai-task-decomposition; deterministic draft-only policy foundation.
assert.equal(decomposeTask({goal:'Build',subtasks:['Design','Test']}).subtasks.length,2);assert.equal(decomposeTask({goal:'x',subtasks:Array(21).fill('a')}).ok,false);
test("Task 85 enforces bounded decomposition",()=>{ assert.equal(decomposeTask({goal:'x',subtasks:Array(21).fill('step')}).ok,false); });
