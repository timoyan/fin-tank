-- 174-shared-portfolio-holdings: book-scoped instruments, positions, and trades
-- Option 1A: strictly independent from personal tanks/transactions and portfolio_capital_events.
-- Ownership convention matches portfolio_capital_events: user_id = book owner's user_id, PK (user_id, id).

CREATE TABLE IF NOT EXISTS portfolio_instruments (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'TWD',
    asset_class TEXT NOT NULL DEFAULT 'stock',
    last_price REAL NOT NULL DEFAULT 0,
    last_price_at INTEGER NOT NULL DEFAULT 0,
    data_source_provider TEXT,
    data_source_code TEXT,
    last_synced_nav_date TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_instruments_book
    ON portfolio_instruments(book_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_instruments_book_updated
    ON portfolio_instruments(book_id, updated_at);

CREATE TABLE IF NOT EXISTS portfolio_positions (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    instrument_id TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    cost_basis REAL NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_book
    ON portfolio_positions(book_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_instrument
    ON portfolio_positions(instrument_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_book_updated
    ON portfolio_positions(book_id, updated_at);

CREATE TABLE IF NOT EXISTS portfolio_trades (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    instrument_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    date TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    unit_price REAL NOT NULL DEFAULT 0,
    amount REAL NOT NULL DEFAULT 0,
    fee REAL NOT NULL DEFAULT 0,
    realized_pnl REAL,
    currency TEXT NOT NULL DEFAULT 'TWD',
    note TEXT,
    created_by TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_trades_book
    ON portfolio_trades(book_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_trades_instrument
    ON portfolio_trades(instrument_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_trades_book_updated
    ON portfolio_trades(book_id, updated_at);
