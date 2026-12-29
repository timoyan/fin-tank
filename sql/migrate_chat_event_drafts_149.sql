-- 149 chat event drafts (safe for existing D1; CREATE IF NOT EXISTS only)
-- Apply locally after review. Do not run against remote D1 from this implement pass.
-- Local: from apps/web, npx wrangler d1 execute fin-tank-db --local --persist-to=../../.wrangler/state --file=../../sql/migrate_chat_event_drafts_149.sql

CREATE TABLE IF NOT EXISTS chat_event_drafts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN (
        'personal_cash',
        'personal_transfer',
        'bank_bill_pay',
        'personal_invest_buy',
        'personal_invest_sell',
        'personal_dividend_cash',
        'personal_dividend_drip',
        'ledger_expense',
        'ledger_income',
        'portfolio_capital',
        'portfolio_invest_buy',
        'portfolio_invest_sell',
        'loan_payoff'
    )),
    payload TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    confirmed_ref TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_chat_event_drafts_user_status_expires
    ON chat_event_drafts(user_id, status, expires_at);
