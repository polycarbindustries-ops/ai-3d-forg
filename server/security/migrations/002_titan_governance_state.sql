-- Persistent governance state. Apply once through an approved migration process.
CREATE TABLE IF NOT EXISTS titan_permission_grants (
 id UUID PRIMARY KEY, action VARCHAR(160) NOT NULL, resource VARCHAR(160) NOT NULL,
 operation VARCHAR(80) NOT NULL, issued_by VARCHAR(200) NOT NULL,
 issued_at BIGINT NOT NULL, expires_at BIGINT NOT NULL CHECK (expires_at > issued_at),
 revoked_at BIGINT NULL
);
CREATE INDEX IF NOT EXISTS titan_permission_scope_idx ON titan_permission_grants
(action,resource,operation,issued_by,expires_at) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS titan_security_audit (
 id UUID PRIMARY KEY, at BIGINT NOT NULL, event_type VARCHAR(120) NOT NULL,
 details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS titan_security_audit_at_idx ON titan_security_audit (at DESC);
CREATE TABLE IF NOT EXISTS titan_emergency_state (
 id SMALLINT PRIMARY KEY CHECK (id=1), stopped BOOLEAN NOT NULL,
 reason VARCHAR(240) NULL, stopped_at BIGINT NULL
);
INSERT INTO titan_emergency_state (id,stopped,reason,stopped_at)
VALUES (1,FALSE,NULL,NULL) ON CONFLICT (id) DO NOTHING;
