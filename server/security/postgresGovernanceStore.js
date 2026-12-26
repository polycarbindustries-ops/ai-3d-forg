const CREATE_GRANT = `INSERT INTO titan_permission_grants (id,action,resource,operation,issued_by,issued_at,expires_at,revoked_at) VALUES ($1,$2,$3,$4,$5,$6,$7,NULL)`;
const REVOKE_GRANT = `UPDATE titan_permission_grants SET revoked_at=$2 WHERE id=$1 AND revoked_at IS NULL`;
const FIND_GRANT = `SELECT id,action,resource,operation,issued_by AS "issuedBy",issued_at AS "issuedAt",expires_at AS "expiresAt",revoked_at AS "revokedAt" FROM titan_permission_grants WHERE action=$1 AND resource=$2 AND operation=$3 AND issued_by=$4 AND revoked_at IS NULL AND expires_at>$5 ORDER BY issued_at DESC LIMIT 1`;
const COUNT_GRANTS = `SELECT COUNT(*)::int AS count FROM titan_permission_grants`;
const INSERT_AUDIT = `INSERT INTO titan_security_audit (id,at,event_type,details) VALUES ($1,$2,$3,$4::jsonb)`;
const LIST_AUDIT = `SELECT id,at,event_type AS type,details FROM titan_security_audit ORDER BY at DESC,id DESC LIMIT $1`;
const GET_STOP = `SELECT stopped,reason,stopped_at AS "stoppedAt" FROM titan_emergency_state WHERE id=1`;
const SET_STOP = `INSERT INTO titan_emergency_state (id,stopped,reason,stopped_at) VALUES (1,$1,$2,$3) ON CONFLICT (id) DO UPDATE SET stopped=EXCLUDED.stopped,reason=EXCLUDED.reason,stopped_at=EXCLUDED.stopped_at`;
export function createPostgresGovernanceStore({pool,auditLimit=500}={}) {
 if(!pool||typeof pool.query!=="function") throw new TypeError("A PostgreSQL-compatible query pool is required.");
 if(!Number.isInteger(auditLimit)||auditLimit<1||auditLimit>5000) throw new TypeError("auditLimit must be between 1 and 5000.");
 return Object.freeze({
  async createGrant(g){await pool.query(CREATE_GRANT,[g.id,g.action,g.resource,g.operation,g.issuedBy,g.issuedAt,g.expiresAt]);},
  async revokeGrant(id,at){const r=await pool.query(REVOKE_GRANT,[id,at]);return r.rowCount===1;},
  async findActiveGrant(s,now,owner){const r=await pool.query(FIND_GRANT,[s.action,s.resource,s.operation,owner,now]);return r.rows?.[0]||null;},
  async countGrants(){const r=await pool.query(COUNT_GRANTS);return Number(r.rows?.[0]?.count||0);},
  async appendAudit(e){const {id,at,type,...details}=e;await pool.query(INSERT_AUDIT,[id,at,type,JSON.stringify(details)]);},
  async listAudit(){const r=await pool.query(LIST_AUDIT,[auditLimit]);return (r.rows||[]).map(x=>({id:x.id,at:x.at,type:x.type,...(x.details||{})}));},
  async getEmergencyStop(){const r=await pool.query(GET_STOP);return r.rows?.[0]||{stopped:false,reason:null,stoppedAt:null};},
  async setEmergencyStop(s){await pool.query(SET_STOP,[s.stopped,s.reason,s.stoppedAt]);}
 });
}
