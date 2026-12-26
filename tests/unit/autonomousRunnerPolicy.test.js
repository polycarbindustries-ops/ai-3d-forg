import test from "node:test";
import assert from "node:assert/strict";
import { createRunnerPolicy, createRunnerSession, evaluateRunnerStart, transitionRunnerTask, isRunnerTaskTerminal } from "../../server/security/autonomousRunnerPolicy.js";

test("runner defaults to one-hour bounded draft-only sessions with zero spend", () => {
  const policy=createRunnerPolicy();
  assert.equal(policy.maxSessionMs,3600000);
  assert.equal(policy.maxAttempts,3);
  assert.equal(policy.maxConcurrent,1);
  assert.equal(policy.maxCostUnits,0);
  assert.equal(policy.productionDeploymentAllowed,false);
  assert.equal(policy.secretsAccessAllowed,false);
  const session=createRunnerSession({policy,startedAt:1000});
  assert.equal(session.deadlineAt,3601000);
});

test("runner stops on time, task, retry, concurrency and emergency-stop limits", () => {
  const policy=createRunnerPolicy({maxTasks:2});
  const session=createRunnerSession({policy,startedAt:1000});
  assert.equal(evaluateRunnerStart({session,policy,now:2000}).allowed,true);
  assert.equal(evaluateRunnerStart({session,policy,now:3601000}).reason,"session-time-limit-reached");
  assert.equal(evaluateRunnerStart({session:{...session,taskCount:2},policy,now:2000}).reason,"task-limit-reached");
  assert.equal(evaluateRunnerStart({session,policy,now:2000,attempts:3}).reason,"retry-limit-reached");
  assert.equal(evaluateRunnerStart({session,policy,now:2000,activeTasks:1}).reason,"concurrency-limit-reached");
  const stopped=createRunnerSession({policy,startedAt:1000,emergencyStop:true});
  assert.equal(evaluateRunnerStart({session:stopped,policy,now:2000}).reason,"emergency-stop-active");
});

test("protected actions require fresh human authorization and task transitions are constrained", () => {
  const policy=createRunnerPolicy(); const session=createRunnerSession({policy,startedAt:1000});
  assert.equal(evaluateRunnerStart({session,policy,now:2000,requestedAction:"production_deploy"}).allowed,false);
  assert.equal(evaluateRunnerStart({session,policy,now:2000,requestedAction:"merge_main"}).allowed,false);
  const running=transitionRunnerTask({id:"1",state:"queued"},"running");
  assert.equal(running.state,"running");
  assert.throws(()=>transitionRunnerTask({id:"1",state:"completed"},"running"),/Invalid/);
  const blocked=transitionRunnerTask({id:"1",state:"running"},"blocked",{reason:"Missing permission"});
  assert.equal(blocked.reason,"Missing permission");
  assert.equal(isRunnerTaskTerminal("completed"),true);
});

test("runner policy rejects unsafe or unbounded configuration", () => {
  assert.throws(()=>createRunnerPolicy({maxAttempts:100}),/maxAttempts/);
  assert.throws(()=>createRunnerPolicy({maxSessionMs:7200000}),/maxSessionMs/);
  assert.throws(()=>createRunnerPolicy({maxCostUnits:1}),/maxCostUnits/);
});
