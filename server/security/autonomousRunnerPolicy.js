const STATES = new Set(["queued","running","paused","completed","failed","cancelled","blocked"]);
const TERMINAL = new Set(["completed","failed","cancelled","blocked"]);
const TRANSITIONS = Object.freeze({
  queued: new Set(["running","paused","cancelled","blocked"]),
  running: new Set(["paused","completed","failed","cancelled","blocked"]),
  paused: new Set(["queued","cancelled","blocked"]),
  completed: new Set(), failed: new Set(["queued"]), cancelled: new Set(), blocked: new Set(["queued","cancelled"])
});
const FORBIDDEN = new Set(["production_deploy","merge_main","delete_production_data","change_credentials","change_permissions","paid_spend","production_config"]);

export function createRunnerPolicy(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Runner policy must be an object.");
  const maxSessionMs = input.maxSessionMs ?? 3600000;
  const maxAttempts = input.maxAttempts ?? 3;
  const maxTasks = input.maxTasks ?? 20;
  const maxConcurrent = input.maxConcurrent ?? 1;
  const maxCostUnits = input.maxCostUnits ?? 0;
  for (const [name,value,min,max] of [["maxSessionMs",maxSessionMs,60000,3600000],["maxAttempts",maxAttempts,1,3],["maxTasks",maxTasks,1,100],["maxConcurrent",maxConcurrent,1,2],["maxCostUnits",maxCostUnits,0,0]]) {
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError(name + " is outside the approved range.");
  }
  return Object.freeze({ maxSessionMs, maxAttempts, maxTasks, maxConcurrent, maxCostUnits, draftBranchesOnly:true, humanReviewBeforeMerge:true, productionDeploymentAllowed:false, paidSpendAllowed:false, secretsAccessAllowed:false, emergencyStopRequired:true });
}

export function createRunnerSession({ policy = createRunnerPolicy(), startedAt = Date.now(), taskCount = 0, emergencyStop = false } = {}) {
  if (!policy || policy.productionDeploymentAllowed !== false || policy.draftBranchesOnly !== true) throw new TypeError("A fail-closed draft-only runner policy is required.");
  if (!Number.isSafeInteger(startedAt) || startedAt < 0 || !Number.isSafeInteger(taskCount) || taskCount < 0) throw new TypeError("Invalid runner session counters.");
  return Object.freeze({ startedAt, deadlineAt: startedAt + policy.maxSessionMs, taskCount, emergencyStop: emergencyStop === true, state: emergencyStop ? "paused" : "queued" });
}

export function evaluateRunnerStart({ session, policy, now = Date.now(), requestedAction = "draft_code", attempts = 0, activeTasks = 0 } = {}) {
  if (!session || !policy) return Object.freeze({ allowed:false, reason:"session-and-policy-required" });
  if (session.emergencyStop) return Object.freeze({ allowed:false, reason:"emergency-stop-active" });
  if (!Number.isSafeInteger(now) || now < 0 || now >= session.deadlineAt) return Object.freeze({ allowed:false, reason:"session-time-limit-reached" });
  if (session.taskCount >= policy.maxTasks) return Object.freeze({ allowed:false, reason:"task-limit-reached" });
  if (!Number.isSafeInteger(attempts) || attempts < 0 || attempts >= policy.maxAttempts) return Object.freeze({ allowed:false, reason:"retry-limit-reached" });
  if (!Number.isSafeInteger(activeTasks) || activeTasks >= policy.maxConcurrent) return Object.freeze({ allowed:false, reason:"concurrency-limit-reached" });
  if (FORBIDDEN.has(requestedAction)) return Object.freeze({ allowed:false, reason:"human-authorization-required-for-protected-action" });
  return Object.freeze({ allowed:true, draftBranchesOnly:true, maxAttempts:policy.maxAttempts, deadlineAt:session.deadlineAt });
}

export function transitionRunnerTask(task, nextState, { reason = null } = {}) {
  if (!task || !STATES.has(task.state) || !STATES.has(nextState)) throw new TypeError("Known current and next states are required.");
  if (!TRANSITIONS[task.state].has(nextState)) throw new Error("Invalid runner task state transition.");
  if (nextState === "blocked" && (typeof reason !== "string" || !reason.trim())) throw new TypeError("Blocked tasks require an audit reason.");
  return Object.freeze({ ...task, state:nextState, updatedAt:Date.now(), ...(reason ? { reason:String(reason).slice(0,500) } : {}) });
}

export function isRunnerTaskTerminal(state) { return TERMINAL.has(state); }
