const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_BYTES = 512 * 1024;
const MAX_FILES = 10;
const MAX_FILE_BYTES = 128 * 1024;
const MAX_TOTAL_BYTES = 512 * 1024;
const SECRET_PATTERNS = [
  /(authorization\s*:\s*bearer\s+)[^\s,;]+/gi,
  /(\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|secret)\b\s*[:=]\s*)["']?[^\s"'&,;]+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g
];

function boundedString(value, max, label) {
  if (typeof value !== "string" || value.length > max) throw new Error(label + " must be a string no longer than " + max + " characters");
  return value;
}

export function redactRunnerSecrets(value) {
  let text = String(value ?? "");
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, (match, prefix) => prefix ? prefix + "[REDACTED]" : "[REDACTED_PRIVATE_KEY]");
  }
  return text.slice(0, 20_000);
}

export function validateModelProposal(proposal, options = {}) {
  const maxFiles = options.maxFiles ?? MAX_FILES;
  const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES;
  const maxTotalBytes = options.maxTotalBytes ?? MAX_TOTAL_BYTES;
  if (!proposal || typeof proposal !== "object" || Array.isArray(proposal)) throw new Error("Model proposal must be an object");
  if (Object.keys(proposal).some(key => !["summary", "files"].includes(key))) throw new Error("Model proposal contains unsupported top-level fields");
  const summary = boundedString(proposal.summary ?? "", 2_000, "summary");
  if (!Array.isArray(proposal.files) || proposal.files.length > maxFiles) throw new Error("Model proposal files must be an array within the configured limit");
  const seen = new Set();
  let totalBytes = 0;
  const files = proposal.files.map(file => {
    if (!file || typeof file !== "object" || Array.isArray(file)) throw new Error("Each proposed file must be an object");
    if (Object.keys(file).some(key => !["path", "content"].includes(key))) throw new Error("Proposed file contains unsupported fields");
    const path = boundedString(file.path, 240, "file path");
    const content = boundedString(file.content, maxFileBytes, "file content");
    if (!path || path.startsWith("/") || path.includes("\\") || path.split("/").some(part => !part || part === "." || part === "..")) throw new Error("Unsafe proposed file path");
    if (!/^(src|server|tests|docs)\/[A-Za-z0-9._/-]+$/.test(path)) throw new Error("Proposed file path is outside the allowed workspace roots");
    if (seen.has(path)) throw new Error("Duplicate proposed file path");
    seen.add(path);
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > maxFileBytes) throw new Error("Proposed file exceeds per-file byte limit");
    totalBytes += bytes;
    if (totalBytes > maxTotalBytes) throw new Error("Model proposal exceeds total byte limit");
    return { path, content };
  });
  return { summary, files, totalBytes };
}

export function classifyAdapterError(error) {
  const name = String(error?.name ?? "");
  const message = redactRunnerSecrets(error?.message ?? error ?? "Unknown adapter error");
  if (name === "AbortError" || /abort|cancel/i.test(message)) return { kind: "CANCELLED", retryable: false, message };
  if (/timeout|timed out/i.test(message)) return { kind: "TIMEOUT", retryable: true, message };
  const status = Number(error?.status ?? error?.statusCode);
  if (status === 429 || status === 408 || status >= 500) return { kind: "TRANSIENT", retryable: true, message };
  if (status >= 400 && status < 500) return { kind: "REJECTED", retryable: false, message };
  return { kind: "UNKNOWN", retryable: false, message };
}

export function createMockAIAdapter({ fixtures = {}, delayMs = 0, error = null } = {}) {
  if (!fixtures || typeof fixtures !== "object" || Array.isArray(fixtures)) throw new Error("Mock fixtures must be an object");
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 10_000) throw new Error("Mock delay must be between 0 and 10000 ms");
  return Object.freeze({
    kind: "mock",
    async propose(input, { signal } = {}) {
      if (signal?.aborted) throw Object.assign(new Error("Mock adapter cancelled"), { name: "AbortError" });
      if (delayMs) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, delayMs);
          const abort = () => { clearTimeout(timer); reject(Object.assign(new Error("Mock adapter cancelled"), { name: "AbortError" })); };
          signal?.addEventListener("abort", abort, { once: true });
        });
      }
      if (error) throw error;
      const key = String(input?.taskId ?? input?.id ?? "default");
      const fixture = fixtures[key] ?? fixtures.default;
      if (!fixture) return { summary: "Deterministic mock: no fixture configured", files: [] };
      return structuredClone(fixture);
    }
  });
}

export function createAdapterGateway({ adapter, timeoutMs = DEFAULT_TIMEOUT_MS, maxOutputBytes = MAX_OUTPUT_BYTES } = {}) {
  if (!adapter || typeof adapter.propose !== "function") throw new Error("An explicitly injected adapter with propose() is required");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) throw new Error("Adapter timeout must be between 1 and 120000 ms");
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > MAX_OUTPUT_BYTES) throw new Error("Adapter output limit is invalid");
  return Object.freeze({
    async propose(input, options = {}) {
      const controller = new AbortController();
      const externalSignal = options.signal;
      const abortFromCaller = () => controller.abort(externalSignal?.reason);
      if (externalSignal?.aborted) abortFromCaller();
      else externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
      let timer;
      let abortListener;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort(new Error("Adapter timeout"));
          reject(Object.assign(new Error("Adapter timeout"), { name: "TimeoutError" }));
        }, timeoutMs);
      });
      const cancelled = new Promise((_, reject) => {
        abortListener = () => reject(Object.assign(new Error("Adapter cancelled"), { name: "AbortError" }));
        if (controller.signal.aborted) abortListener();
        else controller.signal.addEventListener("abort", abortListener, { once: true });
      });
      try {
        const proposal = await Promise.race([Promise.resolve().then(() => adapter.propose(input, { signal: controller.signal })), timeout, cancelled]);
        const serialized = JSON.stringify(proposal);
        if (Buffer.byteLength(serialized ?? "", "utf8") > maxOutputBytes) throw new Error("Adapter output exceeds configured byte limit");
        return validateModelProposal(proposal);
      } finally {
        clearTimeout(timer);
        controller.signal.removeEventListener("abort", abortListener);
        externalSignal?.removeEventListener("abort", abortFromCaller);
      }
    }
  });
}

export function createRunnerDryRunPreview({ tasks, maxTasks = 100, maxConcurrency = 10, maxAttempts = 3, maxSpendUsd = 0 } = {}) {
  if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > maxTasks || tasks.length > 100) throw new Error("Dry-run task count is outside the allowed range");
  if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1 || maxConcurrency > 10) throw new Error("Dry-run concurrency must be between 1 and 10");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 3) throw new Error("Dry-run attempts must be between 1 and 3");
  if (maxSpendUsd !== 0) throw new Error("This runner harness is locked to a zero-spend budget");
  const ids = new Set();
  const normalized = tasks.map(task => {
    if (!task || !Number.isSafeInteger(task.id) || task.id < 1 || ids.has(task.id)) throw new Error("Dry-run tasks need unique positive integer ids");
    ids.add(task.id);
    if (typeof task.title !== "string" || !task.title.trim()) throw new Error("Dry-run task title is required");
    const dependsOn = [...new Set(task.dependsOn ?? [])];
    if (dependsOn.some(id => !Number.isSafeInteger(id) || id < 1 || id === task.id)) throw new Error("Dry-run dependency is invalid");
    return { id: task.id, title: task.title.trim().slice(0, 160), dependsOn: dependsOn.sort((a, b) => a - b), action: "PREVIEW_ONLY" };
  });
  for (const task of normalized) for (const dependency of task.dependsOn) if (!ids.has(dependency)) throw new Error("Dry-run dependency references an unknown task");
  return Object.freeze({
    mode: "DRY_RUN",
    tasks: normalized,
    limits: { maxConcurrency, maxAttempts, maxSpendUsd: 0, externalNetwork: false, commit: false, merge: false, deploy: false },
    readyCount: normalized.filter(task => task.dependsOn.length === 0).length,
    executionStarted: false
  });
}
