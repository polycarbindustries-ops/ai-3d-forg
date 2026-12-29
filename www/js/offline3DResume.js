export function queueRetryDelayMs(attempts, { baseMs = 10_000, maxMs = 5 * 60_000, jitter = 0, random = Math.random } = {}) {
  const count = Math.max(0, Math.min(10, Number(attempts) || 0));
  const exponential = Math.min(maxMs, baseMs * (2 ** count));
  const spread = Math.max(0, Math.min(1, Number(jitter) || 0));
  const sample = Math.max(0, Math.min(1, Number(random()) || 0));
  return Math.max(0, Math.round(exponential * (1 - spread + 2 * spread * sample)));
}

export function create3DResumeCoordinator({ windowTarget, documentTarget, capacitorApp, onResume, startupDelayMs = 1200 } = {}) {
  if (!windowTarget || !documentTarget || typeof onResume !== "function") throw new Error("Resume targets and callback are required");
  let running = null;
  let disposed = false;
  const trigger = source => {
    if (disposed) return Promise.resolve(false);
    if (running) return running;
    running = Promise.resolve().then(() => onResume(source)).then(() => true).finally(() => { running = null; });
    return running;
  };
  const onOnline = () => { void trigger("online"); };
  const onVisibility = () => { if (documentTarget.visibilityState === "visible") void trigger("visible"); };
  const onCapacitorState = state => { if (state?.isActive) void trigger("capacitor-resume"); };
  windowTarget.addEventListener("online", onOnline);
  documentTarget.addEventListener("visibilitychange", onVisibility);
  let capacitorHandle = null;
  if (capacitorApp?.addListener) {
    Promise.resolve(capacitorApp.addListener("appStateChange", onCapacitorState))
      .then(handle => { if (disposed) handle?.remove?.(); else capacitorHandle = handle; })
      .catch(() => {});
  }
  const startupTimer = windowTarget.setTimeout?.(() => { void trigger("startup"); }, startupDelayMs);
  return {
    trigger,
    dispose() {
      disposed = true;
      windowTarget.removeEventListener("online", onOnline);
      documentTarget.removeEventListener("visibilitychange", onVisibility);
      if (startupTimer !== undefined) windowTarget.clearTimeout?.(startupTimer);
      capacitorHandle?.remove?.();
    }
  };
}

export function nextQueueRetryDelayMs(jobs, now = Date.now()) {
  const retryAt = (Array.isArray(jobs) ? jobs : [])
    .filter(job => job && job.file && Number.isFinite(Number(job.nextAttemptAt)) && Number(job.nextAttemptAt) > now)
    .reduce((earliest, job) => Math.min(earliest, Number(job.nextAttemptAt)), Infinity);
  return Number.isFinite(retryAt) ? Math.max(0, retryAt - now) : null;
}
