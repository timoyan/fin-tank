-- Additive: shared portfolio books (portfolio_*).
-- Prefer yarn db:local:reset for local; for remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_portfolio_books.sql

CREATE TABLE IF NOT EXISTS portfolio_books (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'TWD',
    status TEXT NOT NULL DEFAULT 'open',
    sharing_paused INTEGER NOT NULL DEFAULT 0,
    sharing_paused_at INTEGER,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_books_id ON portfolio_books(id);

CREATE TABLE IF NOT EXISTS portfolio_members (
    book_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (book_id, user_id), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_members_user ON portfolio_members(user_id);

CREATE TABLE IF NOT EXISTS portfolio_participants (
    book_id TEXT NOT NULL,
    id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    linked_user_id TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (book_id, id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_participants_book ON portfolio_participants(book_id);

CREATE TABLE IF NOT EXISTS portfolio_invites (
    id TEXT PRIMARY KEY, book_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, email TEXT,
    role TEXT NOT NULL DEFAULT 'editor', status TEXT NOT NULL DEFAULT 'pending',
    max_uses INTEGER NOT NULL DEFAULT 1, use_count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL, created_by TEXT NOT NULL, accepted_by TEXT, revoked_by TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, FOREIGN KEY(created_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_invites_book ON portfolio_invites(book_id);

CREATE TABLE IF NOT EXISTS portfolio_instruments (
    user_id TEXT NOT NULL, id TEXT NOT NULL, book_id TEXT NOT NULL, symbol TEXT NOT NULL, name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'TWD', asset_class TEXT NOT NULL DEFAULT 'stock',
    last_price REAL NOT NULL DEFAULT 0, last_price_at INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_instruments_book ON portfolio_instruments(book_id);

CREATE TABLE IF NOT EXISTS portfolio_positions (
    user_id TEXT NOT NULL, id TEXT NOT NULL, book_id TEXT NOT NULL, instrument_id TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0, cost_basis REAL NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, id), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_book ON portfolio_positions(book_id);

CREATE TABLE IF NOT EXISTS portfolio_events (
    user_id TEXT NOT NULL, id TEXT NOT NULL, book_id TEXT NOT NULL, instrument_id TEXT NOT NULL,
    kind TEXT NOT NULL, quantity REAL, amount REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'TWD',
    exchange_rate REAL, realized_amount REAL, note TEXT, created_by TEXT, date TEXT NOT NULL,
    updated_at INTEGER NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_events_book ON portfolio_events(book_id);
