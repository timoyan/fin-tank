-- Additive: per-person capital / PnL on shared portfolio books.
-- Prefer yarn db:local:reset for local; for remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_portfolio_capital.sql

CREATE TABLE IF NOT EXISTS portfolio_capital_events (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    member_user_id TEXT,
    participant_id TEXT,
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'TWD',
    note TEXT,
    created_by TEXT,
    date TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_capital_events_book ON portfolio_capital_events(book_id);
