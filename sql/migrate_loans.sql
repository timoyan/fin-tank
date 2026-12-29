-- Personal loans + rate periods (not tank-based).
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_loans.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_loans.sql

CREATE TABLE IF NOT EXISTS loans (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'other',
    currency TEXT NOT NULL DEFAULT 'TWD',
    original_principal REAL NOT NULL DEFAULT 0,
    balance REAL NOT NULL DEFAULT 0,
    payment_amount REAL NOT NULL DEFAULT 0,
    term_months INTEGER,
    payment_day INTEGER NOT NULL DEFAULT 1,
    debit_funding_id TEXT NOT NULL,
    interest_category_id TEXT NOT NULL,
    principal_category_id TEXT NOT NULL,
    fee_category_id TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    grace_end_date TEXT,
    debit_from_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    note TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_loans_user ON loans(user_id);

CREATE TABLE IF NOT EXISTS loan_rate_periods (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    loan_id TEXT NOT NULL,
    effective_from TEXT NOT NULL,
    annual_rate_pct REAL NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_loan_rate_periods_loan ON loan_rate_periods(loan_id);
