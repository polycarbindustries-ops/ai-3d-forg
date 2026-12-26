import { randomUUID } from "node:crypto";

const MAX_PAYLOAD_BYTES = 256 * 1024;
const STATES = new Set(["queued","running","retry_wait","succeeded","failed","cancelled"]);

async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const value = await work(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally { client.release(); }
}
function safePayload(payload) {
  if (payload === undefined) payload = {};
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("Job payload must be a JSON object.");
  const encoded = JSON.stringify(payload);
  if (Buffer.byteLength(encoded, "utf8") > MAX_PAYLOAD_BYTES) throw new RangeError("Job payload exceeds 256 KiB.");
  return encoded;
}
function validId(value, label) {
  if (typeof value !== "string" || !value.trim() || value.length > 200) throw new TypeError(label + " is required.");
  return value.trim();
}
function mapJob(row) {
  if (!row) return null;
  return Object.freeze({
    id: row.id, type: row.job_type, payload: row.payload,
    state: row.state, attempts: Number(row.attempts), maxAttempts: Number(row.max_attempts),
    availableAt: Number(row.available_at), leaseOwner: row.lease_owner,
    leaseExpiresAt: row.lease_expires_at == null ? null : Number(row.lease_expires_at),
    cancelRequested: row.cancel_requested === true,
    result: row.result, error: row.error, createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  });
}

export function createPostgresJobQueue({ pool, clock = () => Date.now(), leaseMs = 30000,
  maxAttempts = 4, retryBaseMs = 2000, maxPayloadBytes = MAX_PAYLOAD_BYTES } = {}) {
  if (!pool || typeof pool.connect !== "function" || typeof pool.query !== "function") throw new TypeError("A PostgreSQL pool with connect() and query() is required.");
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 5000 || leaseMs > 300000) throw new TypeError("leaseMs must be 5 seconds to 5 minutes.");
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new TypeError("maxAttempts must be between 1 and 10.");
  if (!Number.isSafeInteger(retryBaseMs) || retryBaseMs < 100 || retryBaseMs > 60000) throw new TypeError("retryBaseMs must be 100ms to 60s.");
  if (!Number.isSafeInteger(maxPayloadBytes) || maxPayloadBytes < 1 || maxPayloadBytes > MAX_PAYLOAD_BYTES) throw new TypeError("maxPayloadBytes is invalid.");

  return Object.freeze({
    async enqueue({ type, payload = {}, idempotencyKey = null, now = clock(), attemptsLimit = maxAttempts } = {}) {
      const jobType = validId(type, "Job type");
      if (jobType.length > 120) throw new TypeError("Job type is too long.");
      if (!Number.isSafeInteger(attemptsLimit) || attemptsLimit < 1 || attemptsLimit > maxAttempts) throw new TypeError("attemptsLimit is invalid.");
      const body = safePayload(payload);
      if (Buffer.byteLength(body, "utf8") > maxPayloadBytes) throw new RangeError("Job payload exceeds configured limit.");
      if (idempotencyKey !== null) idempotencyKey = validId(idempotencyKey, "Idempotency key");
      return transaction(pool, async client => {
        const inserted = await client.query(
          `INSERT INTO titan_jobs (id,job_type,payload,state,attempts,max_attempts,available_at,idempotency_key,created_at,updated_at)
           VALUES ($1,$2,$3::jsonb,'queued',0,$4,$5,$6,$5,$5)
           ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
           RETURNING *`,
          [randomUUID(), jobType, body, attemptsLimit, now, idempotencyKey]
        );
        if (inserted.rows?.[0]) return { created: true, job: mapJob(inserted.rows[0]) };
        if (idempotencyKey) {
          const existing = await client.query("SELECT * FROM titan_jobs WHERE idempotency_key=$1", [idempotencyKey]);
          if (existing.rows?.[0]) return { created: false, job: mapJob(existing.rows[0]) };
        }
        throw new Error("Job enqueue did not create or resolve a job.");
      });
    },

    async claim({ workerId, now = clock() } = {}) {
      workerId = validId(workerId, "Worker ID");
      if (workerId.length > 160) throw new TypeError("Worker ID is too long.");
      return transaction(pool, async client => {
        const stop = await client.query("SELECT stopped FROM titan_emergency_state WHERE id=1 FOR UPDATE");
        if (stop.rows?.[0]?.stopped) return null;
        await client.query(
          `UPDATE titan_jobs SET state=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'retry_wait' END,
           lease_owner=NULL,lease_expires_at=NULL,updated_at=$1
           WHERE state='running' AND lease_expires_at<$1`, [now]
        );
        const claimed = await client.query(
          `WITH candidate AS (
             SELECT id FROM titan_jobs
             WHERE state IN ('queued','retry_wait') AND available_at<=$1 AND cancel_requested=FALSE
             ORDER BY available_at,created_at
             FOR UPDATE SKIP LOCKED LIMIT 1
           )
           UPDATE titan_jobs j SET state='running',attempts=j.attempts+1,lease_owner=$2,
             lease_expires_at=$1+$3,updated_at=$1
           FROM candidate c WHERE j.id=c.id RETURNING j.*`,
          [now, workerId, leaseMs]
        );
        return mapJob(claimed.rows?.[0]);
      });
    },

    async heartbeat(jobId, workerId, now = clock()) {
      const result = await pool.query(
        "UPDATE titan_jobs SET lease_expires_at=$3+$4,updated_at=$3 WHERE id=$1 AND state='running' AND lease_owner=$2 AND cancel_requested=FALSE",
        [validId(jobId,"Job ID"), validId(workerId,"Worker ID"), now, leaseMs]
      );
      return result.rowCount === 1;
    },

    async isEmergencyStopActive() {\n      const result = await pool.query("SELECT stopped FROM titan_emergency_state WHERE id=1");\n      return result.rows?.[0]?.stopped === true;\n    },\n\n    async isCancellationRequested(jobId, workerId) {
      const result = await pool.query("SELECT state,cancel_requested,lease_owner FROM titan_jobs WHERE id=$1", [validId(jobId,"Job ID")]);
      const row = result.rows?.[0];
      return !row || row.state !== "running" || row.lease_owner !== workerId || row.cancel_requested === true;
    },

    async requestCancel(jobId, now = clock()) {
      const result = await pool.query(
        "UPDATE titan_jobs SET cancel_requested=TRUE,updated_at=$2,state=CASE WHEN state IN ('queued','retry_wait') THEN 'cancelled' ELSE state END WHERE id=$1 AND state IN ('queued','retry_wait','running')",
        [validId(jobId,"Job ID"), now]
      );
      return result.rowCount === 1;
    },

    async complete(jobId, workerId, resultValue = null, now = clock()) {
      const encoded = JSON.stringify(resultValue);
      if (encoded && Buffer.byteLength(encoded,"utf8") > MAX_PAYLOAD_BYTES) throw new RangeError("Job result exceeds 256 KiB.");
      const result = await pool.query(
        "UPDATE titan_jobs SET state='succeeded',result=$3::jsonb,error=NULL,lease_owner=NULL,lease_expires_at=NULL,updated_at=$4 WHERE id=$1 AND state='running' AND lease_owner=$2 AND cancel_requested=FALSE",
        [validId(jobId,"Job ID"), validId(workerId,"Worker ID"), encoded, now]
      );
      return result.rowCount === 1;
    },

    async fail(jobId, workerId, error, now = clock()) {
      const message = String(error instanceof Error ? error.message : error).slice(0,1000);
      return transaction(pool, async client => {
        const selected = await client.query("SELECT attempts,max_attempts,cancel_requested FROM titan_jobs WHERE id=$1 AND state='running' AND lease_owner=$2 FOR UPDATE",
          [validId(jobId,"Job ID"), validId(workerId,"Worker ID")]);
        const row = selected.rows?.[0];
        if (!row) return false;
        const cancelled = row.cancel_requested === true;
        const terminal = cancelled || Number(row.attempts) >= Number(row.max_attempts);
        const delay = Math.min(300000, retryBaseMs * (2 ** Math.max(0, Number(row.attempts)-1)));
        await client.query(
          "UPDATE titan_jobs SET state=$3,available_at=$4,error=$5,lease_owner=NULL,lease_expires_at=NULL,updated_at=$6 WHERE id=$1 AND lease_owner=$2",
          [jobId,workerId,cancelled?"cancelled":terminal?"failed":"retry_wait",now+delay,message,now]
        );
        return true;
      });
    },

    async get(jobId) {
      const result = await pool.query("SELECT * FROM titan_jobs WHERE id=$1",[validId(jobId,"Job ID")]);
      return mapJob(result.rows?.[0]);
    },

    async reapExpired(now = clock()) {
      const result = await pool.query(
        `UPDATE titan_jobs SET state=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'retry_wait' END,
         available_at=$1,lease_owner=NULL,lease_expires_at=NULL,error='Worker lease expired',updated_at=$1
         WHERE state='running' AND lease_expires_at<$1 AND cancel_requested=FALSE`, [now]
      );
      return result.rowCount || 0;
    }
  });
}

/** Explicit one-job worker. It never starts a background loop. */
export function createJobWorker({ queue, workerId, handlers, clock = () => Date.now(), pollMs = 1000 } = {}) {
  if (!queue || typeof queue.claim !== "function" || typeof queue.complete !== "function") throw new TypeError("A job queue is required.");
  workerId = validId(workerId,"Worker ID");
  if (!handlers || typeof handlers !== "object") throw new TypeError("A handler registry is required.");
  if (!Number.isSafeInteger(pollMs) || pollMs < 250 || pollMs > 10000) throw new TypeError("pollMs must be 250ms to 10s.");
  return Object.freeze({
    async runOnce() {
      const job = await queue.claim({ workerId, now: clock() });
      if (!job) return { claimed: false };
      const handler = handlers[job.type];
      if (typeof handler !== "function") {
        await queue.fail(job.id, workerId, new Error("No handler registered for job type."), clock());
        return { claimed: true, jobId: job.id, state: (await queue.get(job.id))?.state || "unknown" };
      }
      const controller = new AbortController();
      const monitor = setInterval(async () => {
        try {
          const alive = await queue.heartbeat(job.id,workerId,clock());
          const emergencyStopped = typeof queue.isEmergencyStopActive === "function" && await queue.isEmergencyStopActive();\n          const cancelled = emergencyStopped || !alive || await queue.isCancellationRequested(job.id,workerId);
          if (cancelled && !controller.signal.aborted) controller.abort(new Error("Job lease lost or cancellation requested."));
        } catch {
          if (!controller.signal.aborted) controller.abort(new Error("Job queue unavailable; stopping work."));
        }
      }, pollMs);
      monitor.unref?.();
      try {
        const output = await handler(job.payload,{signal:controller.signal,job});
        if (controller.signal.aborted) throw controller.signal.reason || new Error("Job cancelled.");
        const saved = await queue.complete(job.id,workerId,output,clock());
        return { claimed:true,jobId:job.id,state:saved?"succeeded":"cancelled-or-lease-lost" };
      } catch (error) {
        await queue.fail(job.id,workerId,error,clock());
        return { claimed:true,jobId:job.id,state:(await queue.get(job.id))?.state || "unknown" };
      } finally { clearInterval(monitor); }
    }
  });
}
