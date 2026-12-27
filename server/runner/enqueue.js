import { loadEncryptedState, saveEncryptedState } from "./secureTaskRunner.js";
import { resolve } from "node:path";

const [handler, title, ...depArgs] = process.argv.slice(2);
const secret = process.env.TITAN_RUNNER_KEY;
const statePath = resolve(process.env.TITAN_RUNNER_STATE ?? ".titan-runner/state.enc");
const allowed = new Set(["repo.unit-tests", "repo.build", "repo.runner-tests"]);
if (!secret) throw new Error("TITAN_RUNNER_KEY is required.");
if (!allowed.has(handler)) throw new Error("Handler is not in the approved registry.");
if (!title) throw new Error('Usage: node server/runner/enqueue.js <approved-handler> "<task title>" [dependency-id ...]');
const state = await loadEncryptedState(statePath, secret) ?? { schemaVersion: 1, tasks: [] };
if (state.schemaVersion !== 1 || !Array.isArray(state.tasks)) throw new Error("Unsupported queue schema.");
const nextId = state.tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
const dependsOn = depArgs.map(Number);
if (dependsOn.some(id => !Number.isInteger(id) || id < 1)) throw new Error("Dependencies must be positive task IDs.");
state.tasks.push({ id: nextId, title, handler, dependsOn, attempts: 0, maxAttempts: 3, status: "READY", createdAt: new Date().toISOString() });
await saveEncryptedState(statePath, state, secret);
process.stdout.write("Enqueued task " + nextId + ": " + title + "\n");
