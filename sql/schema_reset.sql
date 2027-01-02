-- Wipe all business + auth tables for multi-tenant rebuild.
-- Run before schema.sql on an existing DB, or delete local .wrangler/state and re-init.

PRAGMA foreign_keys = OFF;

DROP TABLE IF EXISTS chat_event_drafts;
DROP TABLE IF EXISTS net_worth_snapshots;
DROP TABLE IF EXISTS retirement_cashflow_events;
DROP TABLE IF EXISTS retirement_external_assets;
DROP TABLE IF EXISTS retirement_plans;
DROP TABLE IF EXISTS loan_rate_periods;
DROP TABLE IF EXISTS loans;
DROP TABLE IF EXISTS portfolio_capital_events;
DROP TABLE IF EXISTS portfolio_events;
DROP TABLE IF EXISTS portfolio_trades;
DROP TABLE IF EXISTS portfolio_positions;
DROP TABLE IF EXISTS portfolio_instruments;
-- (portfolio_events dropped from product; keep DROP for legacy DBs)
DROP TABLE IF EXISTS portfolio_invites;
DROP TABLE IF EXISTS portfolio_participants;
DROP TABLE IF EXISTS portfolio_members;
DROP TABLE IF EXISTS portfolio_books;
DROP TABLE IF EXISTS ledger_invites;
DROP TABLE IF EXISTS ledger_participants;
DROP TABLE IF EXISTS ledger_members;
DROP TABLE IF EXISTS ledger_expenses;
DROP TABLE IF EXISTS ledger_categories;
DROP TABLE IF EXISTS ledgers;
-- Legacy trip* (if migrate not yet run / mixed local state)
DROP TABLE IF EXISTS trip_invites;
DROP TABLE IF EXISTS trip_members;
DROP TABLE IF EXISTS trip_expenses;
DROP TABLE IF EXISTS trip_categories;
DROP TABLE IF EXISTS trips;
DROP TABLE IF EXISTS bank_statement_profiles;
DROP TABLE IF EXISTS bank_bill_payments;
DROP TABLE IF EXISTS schedules;
DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS positions;
DROP TABLE IF EXISTS instruments;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS category_groups;
DROP TABLE IF EXISTS funding_locations;
DROP TABLE IF EXISTS banks;
DROP TABLE IF EXISTS tanks;
DROP TABLE IF EXISTS tank_types;
DROP TABLE IF EXISTS receipt_upload_usage;
DROP TABLE IF EXISTS oauth_idempotency_keys;
DROP TABLE IF EXISTS oauth_refresh_tokens;
DROP TABLE IF EXISTS oauth_access_tokens;
DROP TABLE IF EXISTS oauth_authorization_codes;
DROP TABLE IF EXISTS oauth_grants;
DROP TABLE IF EXISTS oauth_clients;
DROP TABLE IF EXISTS auth_audit_events;
DROP TABLE IF EXISTS email_change_tokens;
DROP TABLE IF EXISTS registration_invites;
DROP TABLE IF EXISTS auth_rate_buckets;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS email_verification_tokens;
DROP TABLE IF EXISTS webauthn_challenges;
DROP TABLE IF EXISTS user_passkeys;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS oidc_pending_links;
DROP TABLE IF EXISTS oidc_login_states;
DROP TABLE IF EXISTS user_federated_identities;
DROP TABLE IF EXISTS user_password_credentials;
DROP TABLE IF EXISTS users;
-- keep system_configs (rates) optional; drop to fully reset:
DROP TABLE IF EXISTS system_configs;
DROP TABLE IF EXISTS market_price_cache;

PRAGMA foreign_keys = ON;
