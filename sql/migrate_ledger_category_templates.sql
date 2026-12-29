-- Additive: personal ledger category templates (020).
-- Prefer yarn db:local:reset for local; for remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_ledger_category_templates.sql

CREATE TABLE IF NOT EXISTS ledger_category_templates (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    names_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
