-- Additive D1 migration for 124-retirement-plan
-- Safe to run on existing databases where users table already exists.

CREATE TABLE IF NOT EXISTS retirement_plans (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    birth_year INTEGER NOT NULL DEFAULT 1990,
    target_retirement_age INTEGER NOT NULL DEFAULT 60,
    life_expectancy_age INTEGER NOT NULL DEFAULT 90,
    pre_retire_monthly_contribution REAL NOT NULL DEFAULT 0,
    post_retire_monthly_expense REAL NOT NULL DEFAULT 40000,
    inflation_rate_pct REAL NOT NULL DEFAULT 2.0,
    cash_return_pct REAL NOT NULL DEFAULT 1.5,
    invest_pre_return_pct REAL NOT NULL DEFAULT 6.5,
    invest_post_return_pct REAL NOT NULL DEFAULT 4.5,
    display_mode TEXT NOT NULL DEFAULT 'real',
    linked_funding_ids_json TEXT NOT NULL DEFAULT '[]',
    linked_instrument_ids_json TEXT NOT NULL DEFAULT '[]',
    linked_book_ids_json TEXT NOT NULL DEFAULT '[]',
    labor_insurance_json TEXT NOT NULL DEFAULT '{}',
    labor_pension_json TEXT NOT NULL DEFAULT '{}',
    national_pension_json TEXT NOT NULL DEFAULT '{}',
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_retirement_plans_user_updated ON retirement_plans(user_id, updated_at);

CREATE TABLE IF NOT EXISTS retirement_external_assets (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'insurance',
    current_value_twd REAL NOT NULL DEFAULT 0,
    expected_return_pct REAL NOT NULL DEFAULT 2.5,
    note TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_retirement_external_assets_user_updated ON retirement_external_assets(user_id, updated_at);

CREATE TABLE IF NOT EXISTS retirement_cashflow_events (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'milestone',
    direction TEXT NOT NULL DEFAULT 'outflow',
    frequency TEXT NOT NULL DEFAULT 'one_time',
    amount_twd REAL NOT NULL DEFAULT 0,
    start_age INTEGER NOT NULL,
    end_age INTEGER,
    adjust_for_inflation INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_retirement_cashflow_events_user_updated ON retirement_cashflow_events(user_id, updated_at);
