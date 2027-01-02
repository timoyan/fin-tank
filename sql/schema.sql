-- fin-tank canonical schema (per-user multi-tenant)
-- Destructive: drop/recreate DB. Test data may be wiped.
-- ledgers.user_id = owner; ledger_members / ledger_invites = Phase D L2 shared editing.
-- Local: yarn db:local:reset（schema_reset.sql → schema.sql）。勿再跑舊版 incremental／trip* 腳本。

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    nickname TEXT NOT NULL DEFAULT '',
    theme TEXT NOT NULL DEFAULT 'water-drop' CHECK (theme IN ('water-drop', 'deep-reservoir', 'warm-paper')),
    email_verified INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_password_credentials (
    user_id TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_federated_identities (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL,
    email_snapshot TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE(issuer, subject),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_federated_identities_user
    ON user_federated_identities(user_id);

-- 152-authn-oidc: browser-bound single-use OIDC authorization states and pending links
CREATE TABLE IF NOT EXISTS oidc_login_states (
    state_hash TEXT PRIMARY KEY,
    browser_token_hash TEXT NOT NULL,
    provider TEXT NOT NULL,
    intent TEXT NOT NULL CHECK (intent IN ('sign_in', 'link', 'step_up')),
    user_id TEXT,
    nonce TEXT NOT NULL,
    code_verifier TEXT NOT NULL,
    invite_token TEXT,
    redirect_to TEXT NOT NULL DEFAULT '/',
    expires_at INTEGER NOT NULL,
    consumed_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_oidc_login_states_expires
    ON oidc_login_states(expires_at);

CREATE TABLE IF NOT EXISTS oidc_pending_links (
    id TEXT PRIMARY KEY,
    cookie_token_hash TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('collision', 'email_mismatch')),
    target_user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL,
    email_snapshot TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    consumed_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(target_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_oidc_pending_links_target
    ON oidc_pending_links(target_user_id);
CREATE INDEX IF NOT EXISTS idx_oidc_pending_links_expires
    ON oidc_pending_links(expires_at);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    authenticated_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    idle_expires_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    device_summary TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_idle_expires ON sessions(idle_expires_at);

-- Login / register / forgot-password attempt windows. Keys are hashes, not raw emails.
CREATE TABLE IF NOT EXISTS auth_rate_buckets (
    bucket_key TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    hit_count INTEGER NOT NULL
);

-- One-time password reset (plaintext only in email; store SHA-256)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_expires ON password_reset_tokens(expires_at);

-- One-time email verification (plaintext only in email; store SHA-256)
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_email_verification_user ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_expires ON email_verification_tokens(expires_at);

-- One-time registration invites (token hash only; plaintext shown once on create)
CREATE TABLE IF NOT EXISTS registration_invites (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at INTEGER NOT NULL,
    created_by TEXT,
    used_by TEXT,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(created_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_registration_invites_status ON registration_invites(status);
CREATE INDEX IF NOT EXISTS idx_registration_invites_created_by ON registration_invites(created_by);

-- OAuth 2.1 AS for MCP agents (048)
CREATE TABLE IF NOT EXISTS oauth_clients (
    client_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    redirect_uris TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_grants (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    client_id TEXT NOT NULL,
    scopes TEXT NOT NULL,
    resource_constraints TEXT,
    created_at INTEGER NOT NULL,
    revoked_at INTEGER,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(client_id) REFERENCES oauth_clients(client_id)
);
CREATE INDEX IF NOT EXISTS idx_oauth_grants_user ON oauth_grants(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_oauth_grants_user_client_active
    ON oauth_grants(user_id, client_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
    code_hash TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    grant_id TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    scopes TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    resource TEXT,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(client_id) REFERENCES oauth_clients(client_id),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(grant_id) REFERENCES oauth_grants(id)
);

CREATE TABLE IF NOT EXISTS oauth_access_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    client_id TEXT NOT NULL,
    grant_id TEXT NOT NULL,
    scopes TEXT NOT NULL,
    resource TEXT,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(client_id) REFERENCES oauth_clients(client_id),
    FOREIGN KEY(grant_id) REFERENCES oauth_grants(id)
);
CREATE INDEX IF NOT EXISTS idx_oauth_access_grant ON oauth_access_tokens(grant_id);

CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
    token_hash TEXT PRIMARY KEY,
    access_token_hash TEXT,
    grant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    client_id TEXT NOT NULL,
    scopes TEXT NOT NULL,
    resource TEXT,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(grant_id) REFERENCES oauth_grants(id),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(client_id) REFERENCES oauth_clients(client_id)
);
CREATE INDEX IF NOT EXISTS idx_oauth_refresh_grant ON oauth_refresh_tokens(grant_id);

CREATE TABLE IF NOT EXISTS oauth_idempotency_keys (
    user_id TEXT NOT NULL,
    grant_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, grant_id, idempotency_key),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(grant_id) REFERENCES oauth_grants(id)
);

-- Per-user UTC-month receipt upload bytes (no refund on delete)
CREATE TABLE IF NOT EXISTS receipt_upload_usage (
    user_id TEXT NOT NULL,
    year_month TEXT NOT NULL,
    bytes_uploaded INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, year_month),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- 水箱類型（每用戶一份；id 如 cash / credit_card 可重複於不同 user）
CREATE TABLE IF NOT EXISTS tank_types (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    classification TEXT NOT NULL, -- 'asset' | 'liability'
    can_payoff INTEGER NOT NULL DEFAULT 0,
    can_use_for_investment INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- 008: 扁平 tanks 已卸除；新庫僅 banks + funding_locations（見 migrate_drop_tanks.sql）

-- 銀行基本資料（無 currency）
CREATE TABLE IF NOT EXISTS banks (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    typical_statement_day INTEGER,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- 資金位置（取代扁平 tanks 主寫入；遷移保舊 tank id）
CREATE TABLE IF NOT EXISTS funding_locations (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    bank_id TEXT,
    currency TEXT NOT NULL DEFAULT 'TWD',
    balance REAL NOT NULL DEFAULT 0,
    card_last4 TEXT,
    can_pay INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_funding_locations_bank ON funding_locations(user_id, bank_id);

-- 銀行帳單繳費紀錄（不進 transactions；personal sync）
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

CREATE TABLE IF NOT EXISTS category_groups (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS categories (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL, -- 'income' | 'expense'
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS transactions (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    date TEXT NOT NULL,
    category_id TEXT,
    amount REAL NOT NULL,
    source_funding_id TEXT NOT NULL,
    dest_funding_id TEXT,
    description TEXT,
    currency TEXT NOT NULL DEFAULT 'TWD',
    exchange_rate REAL NOT NULL DEFAULT 1.0,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'cash',
    position_id TEXT,
    quantity REAL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- ledgers.user_id = owner（成員見 ledger_members）
CREATE TABLE IF NOT EXISTS ledgers (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    sharing_paused INTEGER NOT NULL DEFAULT 0,
    sharing_paused_at INTEGER,
    allow_mcp_access INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_ledgers_id ON ledgers(id);

-- 每本帳冊獨立科目（不再跨 ledger 共用）
CREATE TABLE IF NOT EXISTS ledger_categories (
    user_id TEXT NOT NULL,
    ledger_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, ledger_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_ledger_categories_ledger ON ledger_categories(ledger_id);

-- 使用者個人帳本科目範本（personal sync）
CREATE TABLE IF NOT EXISTS ledger_category_templates (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    names_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ledger_expenses (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    ledger_id TEXT NOT NULL,
    date TEXT NOT NULL,
    category_id TEXT NOT NULL,
    amount_twd REAL NOT NULL DEFAULT 0,
    amount_foreign REAL NOT NULL DEFAULT 0,
    foreign_currency TEXT,
    fee_twd REAL NOT NULL DEFAULT 0,
    description TEXT,
    payer TEXT,
    payer_user_id TEXT,
    created_by TEXT,
    receipt_url TEXT,
    receipts_json TEXT,
    voice_note_url TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    settled_tx_id TEXT,
    entry_type TEXT NOT NULL DEFAULT 'expense',
    pay_splits_json TEXT,
    cost_shares_json TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_ledger_expenses_ledger ON ledger_expenses(ledger_id);

-- Phase D L2：帳冊成員（role = owner | editor | viewer）
CREATE TABLE IF NOT EXISTS ledger_members (
    ledger_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (ledger_id, user_id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_ledger_members_user ON ledger_members(user_id);

-- 未註冊分攤參與者（僅顯示名稱；可出現在 pay_splits／cost_shares；無登入權限）
CREATE TABLE IF NOT EXISTS ledger_participants (
    ledger_id TEXT NOT NULL,
    id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    linked_user_id TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ledger_id, id)
);

CREATE INDEX IF NOT EXISTS idx_ledger_participants_ledger
  ON ledger_participants(ledger_id);

-- Phase D L2：邀請（token 僅存 hash；完整 token 只在建立時回傳一次）
CREATE TABLE IF NOT EXISTS ledger_invites (
    id TEXT PRIMARY KEY,
    ledger_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'editor',
    status TEXT NOT NULL DEFAULT 'pending',
    max_uses INTEGER NOT NULL DEFAULT 1,
    use_count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    accepted_by TEXT,
    revoked_by TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(created_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_ledger_invites_ledger ON ledger_invites(ledger_id);
CREATE INDEX IF NOT EXISTS idx_ledger_invites_status ON ledger_invites(status);

CREATE TABLE IF NOT EXISTS schedules (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'cash',
    amount REAL NOT NULL,
    category_id TEXT,
    source_funding_id TEXT NOT NULL,
    dest_funding_id TEXT,
    currency TEXT NOT NULL DEFAULT 'TWD',
    frequency TEXT NOT NULL DEFAULT 'monthly',
    interval INTEGER NOT NULL DEFAULT 1,
    interval_years INTEGER NOT NULL DEFAULT 0,
    interval_months INTEGER NOT NULL DEFAULT 0,
    interval_weeks INTEGER NOT NULL DEFAULT 0,
    interval_days INTEGER NOT NULL DEFAULT 0,
    day_of_month INTEGER,
    weekday INTEGER,
    month_of_year INTEGER,
    start_date TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z',
    end_date TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    instrument_id TEXT,
    rule_model TEXT NOT NULL DEFAULT 'legacy',
    is_paused INTEGER NOT NULL DEFAULT 0,
    legacy_status TEXT,
    updated_at INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- 匯率快取：全域共用（非 per-user）
CREATE TABLE IF NOT EXISTS system_configs (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);



-- Shared portfolio books: independent from personal tanks / transactions.
CREATE TABLE IF NOT EXISTS portfolio_books (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'TWD',
    status TEXT NOT NULL DEFAULT 'open',
    sharing_paused INTEGER NOT NULL DEFAULT 0,
    sharing_paused_at INTEGER,
    allow_mcp_access INTEGER NOT NULL DEFAULT 1,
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
-- 未註冊訪客（僅顯示名稱；無登入／無 sync 權；可列在投資簿關聯人）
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
-- Per-person capital / PnL attribution (spreadsheet-style; no book instruments/positions)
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

-- Shared portfolio holdings (174-shared-portfolio-holdings): book-scoped instruments, positions, trades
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
CREATE INDEX IF NOT EXISTS idx_portfolio_instruments_book ON portfolio_instruments(book_id);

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
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_book ON portfolio_positions(book_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_instrument ON portfolio_positions(instrument_id);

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
CREATE INDEX IF NOT EXISTS idx_portfolio_trades_book ON portfolio_trades(book_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_trades_instrument ON portfolio_trades(instrument_id);

CREATE TABLE IF NOT EXISTS instruments (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_instruments_user ON instruments(user_id);

-- Cross-user Fundrich NAV day-cache (specs/025-fundrich-nav-source)；鍵＝基富通 fundId
CREATE TABLE IF NOT EXISTS fundrich_nav_cache (
    fund_id TEXT PRIMARY KEY NOT NULL,
    nav REAL NOT NULL,
    nav_date TEXT NOT NULL,
    currency TEXT NOT NULL,
    fund_name TEXT,
    fetched_on TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

-- Cross-user market price day-cache (140-tw-stock-price-sync)
CREATE TABLE IF NOT EXISTS market_price_cache (
    provider TEXT NOT NULL,
    code TEXT NOT NULL,
    price REAL NOT NULL,
    as_of_date TEXT NOT NULL,
    currency TEXT NOT NULL,
    name TEXT,
    fetched_on TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (provider, code)
);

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

-- 060-optimize-sql-reads: Indexes for incremental sync & keyset pagination & MCP reads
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
CREATE INDEX IF NOT EXISTS idx_portfolio_capital_events_book_updated ON portfolio_capital_events(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_participants_book_updated ON portfolio_participants(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_instruments_book_updated ON portfolio_instruments(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_book_updated ON portfolio_positions(book_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_trades_book_updated ON portfolio_trades(book_id, updated_at);

-- Personal retirement planning (124-retirement-plan)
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
    target_mode TEXT NOT NULL DEFAULT 'living_expense',
    swr_pct REAL NOT NULL DEFAULT 4.0,
    deduct_pensions_from_target INTEGER NOT NULL DEFAULT 0,
    target_monthly_passive_income_twd REAL NOT NULL DEFAULT 60000,
    target_final_asset_twd REAL NOT NULL DEFAULT 10000000,
    final_asset_checkpoint TEXT NOT NULL DEFAULT 'life_expectancy',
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

-- Passkey / WebAuthn credentials and single-use challenges (138-passkey-webauthn)
CREATE TABLE IF NOT EXISTS user_passkeys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    credential_id TEXT NOT NULL UNIQUE,
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    transports TEXT NOT NULL DEFAULT '[]',
    device_type TEXT NOT NULL DEFAULT 'singleDevice',
    backed_up INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_user_passkeys_user ON user_passkeys(user_id);

CREATE TABLE IF NOT EXISTS webauthn_challenges (
    id TEXT PRIMARY KEY,
    challenge TEXT NOT NULL,
    kind TEXT NOT NULL,
    user_id TEXT,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expires ON webauthn_challenges(expires_at);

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

-- 149-colloquial-chat: pending finance-event drafts (confirm writes existing tables)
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

-- 153-authn-session-ops: single-use email change tokens & security audit log
CREATE TABLE IF NOT EXISTS email_change_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    new_email TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_email_change_tokens_user
    ON email_change_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_email_change_tokens_expires
    ON email_change_tokens(expires_at);

CREATE TABLE IF NOT EXISTS auth_audit_events (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    event_type TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure')),
    device_summary TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_auth_audit_events_user_created
    ON auth_audit_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_audit_events_created
    ON auth_audit_events(created_at);

-- 156-agent-grant-hardening: authorization audit log for MCP writes and all denials
CREATE TABLE IF NOT EXISTS authz_audit_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    principal_kind TEXT NOT NULL,
    grant_id TEXT,
    capability TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    decision TEXT NOT NULL,
    reason TEXT,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_authz_audit_user_time
    ON authz_audit_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_authz_audit_grant_time
    ON authz_audit_events(grant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_authz_audit_created
    ON authz_audit_events(created_at);





