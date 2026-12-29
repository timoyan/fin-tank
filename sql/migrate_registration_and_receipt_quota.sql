-- Additive: registration_invites + receipt_upload_usage for existing D1.
-- Prefer yarn db:local:reset for local; remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_registration_and_receipt_quota.sql

CREATE TABLE IF NOT EXISTS registration_invites (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at INTEGER NOT NULL,
    created_by TEXT,
    used_by TEXT,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(created_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_registration_invites_status ON registration_invites(status);
CREATE INDEX IF NOT EXISTS idx_registration_invites_created_by ON registration_invites(created_by);

CREATE TABLE IF NOT EXISTS receipt_upload_usage (
    user_id TEXT NOT NULL,
    year_month TEXT NOT NULL,
    bytes_uploaded INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, year_month),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
