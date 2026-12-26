const DEFAULT_MAX_NODES = 32;
const DEFAULT_MAX_CONCURRENCY = 4;
const DEFAULT_TIMEOUT_MS = 15000;
const MAX_TIMEOUT_MS = 60000;
const MAX_TASK_CHARS = 4000;
const ROLES = new Set(["research","coding","3d","qa","security","business"]);

function text(value, label, max = 160) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new TypeError(label + " must be a non-empty string within " + max + " characters.");
  }
  return value.trim();
}

function normalizePlan(plan, limits) {
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.tasks)) {
    throw new TypeError("Plan must contain a tasks array.");
  }
  if (plan.tasks.length < 1 || plan.tasks.length > limits.maxNodes) {
    throw new RangeError("Plan task count is outside configured bounds.");
  }
  const ids = new Set();
  const tasks = plan.tasks.map((raw) => {
    const id = text(raw?.id, "Task id");
    if (ids.has(id)) throw new TypeError("Task ids must be unique.");
    ids.add(id);
    const role = text(raw?.role, "Task role", 40);
    if (!ROLES.has(role)) throw new TypeError("Unsupported agent role: " + role);
    const task = text(raw?.task, "Task description", MAX_TASK_CHARS);
    const dependsOn = raw?.dependsOn === undefined ? [] : raw.dependsOn;
    if (!Array.isArray(dependsOn) || dependsOn.length > limits.maxNodes) {
      throw new TypeError("dependsOn must be a bounded array.");
    }
    const timeoutMs = raw?.timeoutMs ?? limits.timeoutMs;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS) {
      throw new RangeError("Task timeout must be between 100ms and 60s.");
    }
    if (raw?.requiresApproval !== undefined && typeof raw.requiresApproval !== "boolean") {
      throw new TypeError("requiresApproval must be boolean.");
    }
    return Object.freeze({
      id, role, task, dependsOn: [...new Set(dependsOn.map(x => text(x, "Dependency id")))],
      timeoutMs, requiresApproval: raw?.requiresApproval === true
    });
  });
  for (const item of tasks) {
    for (const dependency of item.dependsOn) {
      if (!ids.has(dependency)) throw new TypeError("Unknown dependency " + dependency + " for " + item.id);
      if (dependency === item.id) throw new TypeError("A task cannot depend on itself.");
    }
  }
  const remaining = new Map(tasks.map(t => [t.id, t.dependsOn.length]));
  const ready = tasks.filter(t => remaining.get(t.id) === 0).map(t => t.id);
  let visited = 0;
  while (ready.length) {
    const id = ready.shift(); visited++;
    for (const item of tasks) if (item.dependsOn.includes(id)) {
      remaining.set(item.id, remaining.get(item.id) - 1);
      if (remaining.get(item.id) === 0) ready.push(item.id);
    }
  }
  if (visited !== tasks.length) throw new TypeError("Plan contains a dependency cycle.");
  return tasks;
}

export function createMultiAgentOrchestrator({
  executeAgent,
  requestApproval = async () => false,
  clock = () => Date.now(),
  maxNodes = DEFAULT_MAX_NODES,
  maxConcurrency = DEFAULT_MAX_CONCURRENCY,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  if (typeof executeAgent !== "function") throw new TypeError("executeAgent adapter is required.");
  if (typeof requestApproval !== "function") throw new TypeError("requestApproval adapter must be a function.");
  if (!Number.isSafeInteger(maxNodes) || maxNodes < 1 || maxNodes > DEFAULT_MAX_NODES) throw new RangeError("maxNodes must be 1 to 32.");
  if (!Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1 || maxConcurrency > DEFAULT_MAX_CONCURRENCY) throw new RangeError("maxConcurrency must be 1 to 4.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS) throw new RangeError("timeoutMs must be 100ms to 60s.");

  return Object.freeze({
    async run(plan, { signal: parentSignal, context = {} } = {}) {
      const tasks = normalizePlan(plan, { maxNodes, timeoutMs });
      const controller = new AbortController();
      const abortFromParent = () => controller.abort(parentSignal.reason || new Error("Orchestration cancelled."));
      if (parentSignal?.aborted) abortFromParent();
      else parentSignal?.addEventListener("abort", abortFromParent, { once: true });

      const results = new Map();
      const states = new Map(tasks.map(t => [t.id, "pending"]));
      const pending = new Map(tasks.map(t => [t.id, t]));
      const startedAt = clock();
      let failure = null;
      try {
        while (pending.size && !controller.signal.aborted && !failure) {
          const ready = [...pending.values()].filter(t =>
            t.dependsOn.every(id => states.get(id) === "succeeded")
          ).slice(0, maxConcurrency);
          if (!ready.length) {
            const blocked = [...pending.values()].some(t =>
              t.dependsOn.some(id => ["failed","blocked","cancelled"].includes(states.get(id)))
            );
            if (blocked) {
              for (const t of pending.values()) states.set(t.id, "blocked");
              pending.clear();
              break;
            }
            throw new Error("Orchestration stalled: no runnable tasks.");
          }
          for (const task of ready) {
            pending.delete(task.id);
            states.set(task.id, "running");
          }
          const batch = await Promise.all(ready.map(async task => {
            if (controller.signal.aborted) return { task, state: "cancelled" };
            if (task.requiresApproval) {
              let approved = false;
              try {
                approved = await requestApproval({
                  taskId: task.id, role: task.role, description: task.task,
                  signal: controller.signal
                }) === true;
              } catch { approved = false; }
              if (!approved) return { task, state: "blocked", error: "Explicit approval not granted." };
            }
            const inputs = Object.freeze(Object.fromEntries(
              task.dependsOn.map(id => [id, results.get(id)])
            ));
            const taskController = new AbortController();
            const abortTask = () => taskController.abort(controller.signal.reason || new Error("Orchestration cancelled."));
            controller.signal.addEventListener("abort", abortTask, { once: true });
            if (controller.signal.aborted) abortTask();
            let timeout;
            try {
              const work = Promise.resolve().then(() => {
                if (taskController.signal.aborted) throw taskController.signal.reason || new Error("Task cancelled.");
                return executeAgent({
                role: task.role, task: task.task, inputs, context,
                signal: taskController.signal, taskId: task.id
              });
              });
              const timed = new Promise((_, reject) => {
                timeout = setTimeout(() => {
                  taskController.abort(new Error("Agent task timed out."));
                  reject(new Error("Agent task timed out."));
                }, task.timeoutMs);
              });
              const output = await Promise.race([work, timed]);
              if (taskController.signal.aborted || controller.signal.aborted) {
                return { task, state: "cancelled" };
              }
              const encoded = JSON.stringify(output ?? null);
              if (encoded && Buffer.byteLength(encoded, "utf8") > 256 * 1024) {
                throw new RangeError("Agent output exceeds 256 KiB.");
              }
              return { task, state: "succeeded", output: output ?? null };
            } catch (error) {
              return { task, state: controller.signal.aborted ? "cancelled" : "failed",
                error: String(error?.message || error).slice(0, 1000) };
            } finally {
              clearTimeout(timeout);
              controller.signal.removeEventListener("abort", abortTask);
            }
          }));
          for (const item of batch) {
            states.set(item.task.id, item.state);
            if (item.state === "succeeded") results.set(item.task.id, item.output);
            if (item.state === "failed" || item.state === "blocked") failure ||= item;
          }
          if (failure) {
            for (const task of pending.values()) states.set(task.id, "blocked");
            pending.clear();
          }
        }
        if (controller.signal.aborted) {
          for (const [id, state] of states) if (state === "pending" || state === "running") states.set(id, "cancelled");
        }
        const taskResults = tasks.map(t => ({
          id: t.id, role: t.role, state: states.get(t.id),
          ...(results.has(t.id) ? { output: results.get(t.id) } : {}),
          ...(failure?.task.id === t.id ? { error: failure.error } : {})
        }));
        const success = taskResults.every(t => t.state === "succeeded");
        return Object.freeze({
          success, status: success ? "completed" : controller.signal.aborted ? "stopped" : "incomplete",
          startedAt, finishedAt: clock(), tasks: taskResults
        });
      } finally {
        parentSignal?.removeEventListener("abort", abortFromParent);
      }
    }
  });
}
