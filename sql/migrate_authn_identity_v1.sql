-- Non-destructive migration for 151-authn-identity.
-- Preserves all users.id rows, financial data, user_passkeys, and MCP OAuth grants.
-- Clears legacy sessions (users will sign in again under the new session schema).
--
-- Avoids DROP/rebuild of users because Cloudflare D1 ignores PRAGMA foreign_keys = OFF
-- on remote execution. Uses ALTER TABLE ADD/DROP COLUMN (SQLite 3.35+ / D1 supported).
--
-- Usage:
--   npx wrangler d1 execute fin-tank-db --local --file=sql/migrate_authn_identity_v1.sql
--   (Remote only when explicitly approved by operator.)

-- 1. Create decoupled password credentials table and backfill from users.password_hash
CREATE TABLE IF NOT EXISTS user_password_credentials (
    user_id TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO user_password_credentials (user_id, password_hash, updated_at)
SELECT id, password_hash, created_at
FROM users
WHERE password_hash IS NOT NULL AND password_hash != '';

-- 2. Alter users in place (zero foreign-key churn)
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled'));
ALTER TABLE users DROP COLUMN password_hash;

-- 3. Pre-provision federated identities table for Slice 2 (authn-oidc)
CREATE TABLE IF NOT EXISTS user_federated_identities (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL,
    email_snapshot TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE(issuer, subject),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_federated_identities_user
    ON user_federated_identities(user_id);

-- 4. Rebuild sessions with idle timeout, activity tracking, and device_summary
-- (sessions has no incoming foreign keys, so DROP + CREATE is safe on D1.)
DROP TABLE IF EXISTS sessions;
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    authenticated_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    idle_expires_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    device_summary TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_idle_expires ON sessions(idle_expires_at);
