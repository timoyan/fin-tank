-- Additive: unregistered ledger split/settlement participants (display name only).
-- Prefer yarn db:local:reset for local; for remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_ledger_participants.sql

CREATE TABLE IF NOT EXISTS ledger_participants (
    ledger_id TEXT NOT NULL,
    id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    linked_user_id TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ledger_id, id)
);

CREATE INDEX IF NOT EXISTS idx_ledger_participants_ledger ON ledger_participants(ledger_id);
