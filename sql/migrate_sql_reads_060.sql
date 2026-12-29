-- Migration 060: Add indexes for incremental sync, keyset pagination, and MCP reads
-- Feature: specs/060-optimize-sql-reads

CREATE INDEX IF NOT EXISTS idx_transactions_user_updated ON transactions(user_id, updated_at, id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX IF NOT EXISTS idx_categories_user_updated ON categories(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_category_groups_user_updated ON category_groups(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_schedules_user_updated ON schedules(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_banks_user_updated ON banks(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_funding_locations_user_updated ON funding_locations(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_tank_types_user_updated ON tank_types(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_loans_user_updated ON loans(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_loan_rate_periods_user_updated ON loan_rate_periods(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_instruments_user_updated ON instruments(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_positions_user_updated ON positions(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_ledger_category_templates_user_updated ON ledger_category_templates(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_ledgers_user_updated ON ledgers(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_ledger_expenses_ledger_updated ON ledger_expenses(ledger_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_ledger_categories_ledger_updated ON ledger_categories(ledger_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_ledger_participants_ledger_updated ON ledger_participants(ledger_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_books_user_updated ON portfolio_books(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_instruments_book_updated ON portfolio_instruments(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_book_updated ON portfolio_positions(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_events_book_updated ON portfolio_events(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_capital_events_book_updated ON portfolio_capital_events(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_participants_book_updated ON portfolio_participants(book_id, updated_at);
