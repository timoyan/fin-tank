-- 156-agent-grant-hardening: per-grant resource_constraints, shared container allow_mcp_access, and authz_audit_events
-- Incremental migration for existing D1 databases. Mirror in sql/schema.sql.

ALTER TABLE oauth_grants ADD COLUMN resource_constraints TEXT;

ALTER TABLE ledgers ADD COLUMN allow_mcp_access INTEGER NOT NULL DEFAULT 1;

ALTER TABLE portfolio_books ADD COLUMN allow_mcp_access INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS authz_audit_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  principal_kind TEXT NOT NULL,
  grant_id TEXT,
  capability TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  decision TEXT NOT NULL,
  reason TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_authz_audit_user_time
  ON authz_audit_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_authz_audit_grant_time
  ON authz_audit_events (grant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_authz_audit_created
  ON authz_audit_events (created_at);
