-- 007: banks + funding_locations; rename *_tank_id → *_funding_id
-- Apply on existing D1 (local/remote). Fresh installs use schema.sql.

CREATE TABLE IF NOT EXISTS banks (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    typical_statement_day INTEGER,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS funding_locations (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    bank_id TEXT,
    currency TEXT NOT NULL DEFAULT 'TWD',
    balance REAL NOT NULL DEFAULT 0,
    card_last4 TEXT,
    can_pay INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_funding_locations_bank ON funding_locations(user_id, bank_id);

-- SQLite: rename columns when old names still present (ignore errors if already renamed)
-- Use rebuild pattern for transactions / schedules / loans if ALTER RENAME unsupported on older builds.
-- Cloudflare D1 supports RENAME COLUMN.

ALTER TABLE transactions RENAME COLUMN source_tank_id TO source_funding_id;
ALTER TABLE transactions RENAME COLUMN dest_tank_id TO dest_funding_id;
ALTER TABLE schedules RENAME COLUMN source_tank_id TO source_funding_id;
ALTER TABLE schedules RENAME COLUMN dest_tank_id TO dest_funding_id;
ALTER TABLE loans RENAME COLUMN debit_tank_id TO debit_funding_id;
