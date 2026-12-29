-- Additive: existing D1 without receipts_json (after schema already applied).
-- Prefer yarn db:local:reset for local; for remote if you cannot wipe:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_receipts_json.sql
-- Safe to re-run only if column missing (SQLite cannot IF NOT EXISTS on ADD COLUMN
-- in older versions — ignore "duplicate column" errors).

ALTER TABLE ledger_expenses ADD COLUMN receipts_json TEXT;
