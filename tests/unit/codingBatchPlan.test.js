import test from "node:test";
import assert from "node:assert/strict";
import { createCodingBatchPlan } from "../../server/runner/codingBatchPlan.js";

const sha = "a".repeat(40);
const t = (id, dependsOn = []) => ({ id, title: "Task " + id, baseCommit: sha, dependsOn });

test("plans ten independent tasks in one deterministic wave", () => {
  const plan = createCodingBatchPlan({ tasks: Array.from({ length: 10 }, (_, i) => t(i + 1)) });
  assert.equal(plan.taskCount, 10);
  assert.equal(plan.waveCount, 1);
  assert.deepEqual(plan.waves[0].map(x => x.id), [1,2,3,4,5,6,7,8,9,10]);
});

test("splits 25 independent tasks into concurrency-bounded waves", () => {
  const plan = createCodingBatchPlan({ tasks: Array.from({ length: 25 }, (_, i) => t(i + 1)), concurrency: 10 });
  assert.deepEqual(plan.waves.map(w => w.length), [10,10,5]);
});

test("places dependencies only after their prerequisites", () => {
  const plan = createCodingBatchPlan({ tasks: [t(3, [2]), t(1), t(2, [1])], concurrency: 10 });
  assert.deepEqual(plan.waves.map(w => w.map(x => x.id)), [[1],[2],[3]]);
});

test("supports independent branches that converge", () => {
  const plan = createCodingBatchPlan({ tasks: [t(4,[2,3]),t(3,[1]),t(2,[1]),t(1)] });
  assert.deepEqual(plan.waves.map(w => w.map(x => x.id)), [[1],[2,3],[4]]);
});

test("rejects missing external dependencies instead of assuming success", () => {
  assert.throws(() => createCodingBatchPlan({ tasks: [t(1,[99])] }), /missing dependency/);
});

test("rejects dependency cycles", () => {
  assert.throws(() => createCodingBatchPlan({ tasks: [t(1,[2]),t(2,[1])] }), /cycle/);
});

test("rejects duplicate ids, self-dependencies and repeated dependencies", () => {
  assert.throws(() => createCodingBatchPlan({ tasks: [t(1),t(1)] }), /unique/);
  assert.throws(() => createCodingBatchPlan({ tasks: [t(1,[1])] }), /self-referential/);
  assert.throws(() => createCodingBatchPlan({ tasks: [t(1),t(2,[1,1])] }), /duplicated/);
});

test("enforces batch, concurrency, title and commit limits", () => {
  assert.throws(() => createCodingBatchPlan({ tasks: [] }), /1 and 100/);
  assert.throws(() => createCodingBatchPlan({ tasks: Array.from({length:101},(_,i)=>t(i+1)) }), /1 and 100/);
  assert.throws(() => createCodingBatchPlan({ tasks: [t(1)], concurrency: 11 }), /between 1 and 10/);
  assert.throws(() => createCodingBatchPlan({ tasks: [{...t(1), title:" "}] }), /non-empty title/);
  assert.throws(() => createCodingBatchPlan({ tasks: [{...t(1), baseCommit:"bad"}] }), /40-character/);
});

test("normalizes ordering and produces stable plan hashes", () => {
  const a = createCodingBatchPlan({ tasks: [t(2),t(1)] });
  const b = createCodingBatchPlan({ tasks: [t(1),t(2)] });
  assert.equal(a.planHash, b.planHash);
  assert.equal(a.planHash.length, 64);
});

test("returns deeply frozen plan data", () => {
  const plan = createCodingBatchPlan({ tasks: [t(1),t(2,[1])] });
  assert.ok(Object.isFrozen(plan));
  assert.ok(Object.isFrozen(plan.tasks));
  assert.ok(Object.isFrozen(plan.tasks[0]));
  assert.ok(Object.isFrozen(plan.waves[0]));
  assert.throws(() => { plan.tasks[0].title = "changed"; }, TypeError);
});
