import { randomUUID } from "node:crypto";

const MAX_PAYLOAD_BYTES = 64 * 1024;
const FORBIDDEN = new Set(["production_deploy","merge_main","delete_production_data","change_credentials","change_permissions","paid_spend","production_config"]);

function boundedText(value, max, name) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(name + " is required and must be bounded.");
  return value.trim();
}
function safePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("A JSON object payload is required.");
  const text = JSON.stringify(payload);
  if (Buffer.byteLength(text, "utf8") > MAX_PAYLOAD_BYTES) throw new TypeError("Job payload exceeds 64 KiB.");
  const action = payload.action;
  if (typeof action === "string" && FORBIDDEN.has(action)) throw new TypeError("Protected actions require separate human authorization.");
  return text;
}
function boundedInt(value, min, max, name) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError(name + " is outside the allowed range.");
  return value;
}

const ENQUEUE = `INSERT INTO titan_autonomous_jobs
(id, owner_key_hash, idempotency_key, task_type, payload_json, state, max_attempts, available_at, expires_at, priority)
VALUES ($1,$2,$3,$4,$5::jsonb,'queued',$6,$7,$8,$9)
ON CONFLICT (owner_key_hash, idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
RETURNING id, state, attempts, max_attempts, available_at, expires_at`;

const CLAIM = `WITH exhausted AS (
  UPDATE titan_autonomous_jobs SET state='failed', worker_id=NULL, lease_expires_at=NULL,
    last_error_code='lease_expired_attempts_exhausted', updated_at=$1
  WHERE state='running' AND lease_expires_at <= $1 AND attempts >= max_attempts
  RETURNING id
), candidate AS (
  SELECT id FROM titan_autonomous_jobs
  WHERE expires_at > $1
    AND available_at <= $1
    AND attempts < max_attempts
    AND (state = 'queued' OR (state = 'running' AND lease_expires_at <= $1))
  ORDER BY priority DESC, available_at ASC, created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
UPDATE titan_autonomous_jobs AS job
SET state='running', worker_id=$2, lease_expires_at=$3,
    attempts=job.attempts+1, updated_at=$1
FROM candidate
WHERE job.id=candidate.id
RETURNING job.id, job.owner_key_hash, job.task_type, job.payload_json,
          job.attempts, job.max_attempts, job.lease_expires_at`;

export function createPostgresAutonomousJobQueue({ pool, clock = () => Date.now(), defaultLeaseMs = 30000, defaultTtlMs = 3600000 } = {}) {
  if (!pool || typeof pool.query !== "function") throw new TypeError("A PostgreSQL pool with query() is required.");
  boundedInt(defaultLeaseMs, 5000, 300000, "defaultLeaseMs");
  boundedInt(defaultTtlMs, 60000, 86400000, "defaultTtlMs");
  return Object.freeze({
    async enqueue({ ownerKeyHash, idempotencyKey, taskType, payload, maxAttempts = 3, priority = 0, ttlMs = defaultTtlMs } = {}) {
      if (typeof ownerKeyHash !== "string" || !/^[a-f0-9]{64}$/.test(ownerKeyHash)) throw new TypeError("A SHA-256 owner hash is required.");
      const idem = boundedText(idempotencyKey, 120, "idempotencyKey");
      const type = boundedText(taskType, 80, "taskType");
      const body = safePayload(payload);
      const attempts = boundedInt(maxAttempts, 1, 3, "maxAttempts");
      const rank = boundedInt(priority, -10, 10, "priority");
      const ttl = boundedInt(ttlMs, 60000, 86400000, "ttlMs");
      const now = clock();
      if (!Number.isSafeInteger(now) || now < 0) throw new TypeError("Clock returned an invalid timestamp.");
      const id = randomUUID();
      const result = await pool.query(ENQUEUE, [id, ownerKeyHash, idem, type, body, attempts, new Date(now), new Date(now + ttl), rank]);
      return result.rows?.[0] ?? null;
    },
    async claimNext({ workerId, leaseMs = defaultLeaseMs } = {}) {
      const worker = boundedText(workerId, 120, "workerId");
      const lease = boundedInt(leaseMs, 5000, 300000, "leaseMs");
      const now = clock();
      if (!Number.isSafeInteger(now) || now < 0) throw new TypeError("Clock returned an invalid timestamp.");
      const result = await pool.query(CLAIM, [new Date(now), worker, new Date(now + lease)]);
      return result.rows?.[0] ?? null;
    },
    async heartbeat({ jobId, workerId, leaseMs = defaultLeaseMs } = {}) {
      const job = boundedText(jobId, 64, "jobId");
      const worker = boundedText(workerId, 120, "workerId");
      const lease = boundedInt(leaseMs, 5000, 300000, "leaseMs");
      const now = clock();
      const result = await pool.query(
        `UPDATE titan_autonomous_jobs SET lease_expires_at=$4, updated_at=$3
         WHERE id=$1 AND worker_id=$2 AND state='running' AND lease_expires_at>$3
         RETURNING id, lease_expires_at`,
        [job, worker, new Date(now), new Date(now + lease)]
      );
      return result.rows?.[0] ?? null;
    },
    async complete({ jobId, workerId, result: output = {} } = {}) {
      const job = boundedText(jobId, 64, "jobId");
      const worker = boundedText(workerId, 120, "workerId");
      const body = safePayload(output);
      const now = clock();
      const response = await pool.query(
        `UPDATE titan_autonomous_jobs SET state='completed', result_json=$3::jsonb,
         worker_id=NULL, lease_expires_at=NULL, updated_at=$4
         WHERE id=$1 AND worker_id=$2 AND state='running' AND lease_expires_at>$4
         RETURNING id, state`,
        [job, worker, body, new Date(now)]
      );
      return response.rows?.[0] ?? null;
    },
    async fail({ jobId, workerId, errorCode = "task_failed" } = {}) {
      const job = boundedText(jobId, 64, "jobId");
      const worker = boundedText(workerId, 120, "workerId");
      const code = boundedText(errorCode, 80, "errorCode").replace(/[^a-zA-Z0-9_.-]/g, "_");
      const now = clock();
      const response = await pool.query(
        `UPDATE titan_autonomous_jobs SET
         state=CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
         available_at=CASE WHEN attempts >= max_attempts THEN available_at ELSE $3 + INTERVAL '5 seconds' END,
         worker_id=NULL, lease_expires_at=NULL, last_error_code=$4, updated_at=$3
         WHERE id=$1 AND worker_id=$2 AND state='running' AND lease_expires_at>$3
         RETURNING id, state, attempts`,
        [job, worker, new Date(now), code]
      );
      return response.rows?.[0] ?? null;
    }
  });
}
