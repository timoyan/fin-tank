-- Additive: personal bank bill payments sync (051).
-- Prefer yarn db:local:reset for local; for remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_bank_bill_payments.sql

CREATE TABLE IF NOT EXISTS bank_bill_payments (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    bank_id TEXT NOT NULL,
    bill_year_month TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'TWD',
    debit_funding_id TEXT NOT NULL,
    paid_at INTEGER NOT NULL,
    note TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_bank_bill_payments_user_updated
  ON bank_bill_payments(user_id, updated_at);
