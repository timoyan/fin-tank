-- 142-net-worth-history: Monthly personal net worth & open loan snapshots (TWD)
CREATE TABLE IF NOT EXISTS net_worth_snapshots (
    user_id TEXT NOT NULL,
    year_month TEXT NOT NULL,
    tanks_twd REAL NOT NULL DEFAULT 0,
    portfolio_twd REAL NOT NULL DEFAULT 0,
    shared_books_twd REAL NOT NULL DEFAULT 0,
    loans_twd REAL NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'auto',
    captured_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, year_month),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_user_month
    ON net_worth_snapshots(user_id, year_month);
