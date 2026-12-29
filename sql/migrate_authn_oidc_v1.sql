-- Additive migration for 152-authn-oidc (safe on existing remote D1).
-- Adds browser-bound single-use OIDC authorization state and pending link tables.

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
