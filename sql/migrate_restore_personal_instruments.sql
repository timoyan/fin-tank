-- Restore personal instruments / positions (with asset_class).
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_restore_personal_instruments.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_restore_personal_instruments.sql

CREATE TABLE IF NOT EXISTS instruments (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'TWD',
    asset_class TEXT NOT NULL DEFAULT 'stock',
    last_price REAL NOT NULL DEFAULT 0,
    last_price_at INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_instruments_user ON instruments(user_id);

CREATE TABLE IF NOT EXISTS positions (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    instrument_id TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    cost_basis REAL NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_positions_user ON positions(user_id);
CREATE INDEX IF NOT EXISTS idx_positions_instrument ON positions(instrument_id);
