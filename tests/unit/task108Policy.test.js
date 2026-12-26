import test from "node:test";
import assert from "node:assert/strict";
// Task 108: fair-queue-scheduler. Deterministic, draft-only policy test.
export function scheduleFairQueues(queues={},maxJobs=20){const names=Object.keys(queues).sort(),out=[];while(out.length<maxJobs){let moved=false;for(const name of names){if(queues[name]?.length&&out.length<maxJobs){out.push({owner:name,job:queues[name].shift()});moved=true}}if(!moved)break}return out}
test("Task 108 policy contract",()=>{assert.deepEqual(scheduleFairQueues({a:[1,2],b:[3]},3).map(x=>x.owner),['a','b','a']);});
