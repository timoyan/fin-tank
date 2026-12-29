-- Add debit_from_date: auto-debit catch-up starts here (no backfill before create day).
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_loan_debit_from.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_loan_debit_from.sql

ALTER TABLE loans ADD COLUMN debit_from_date TEXT;

-- Existing rows: keep historical catch-up from start_date (pre-fix behavior).
UPDATE loans
SET debit_from_date = start_date
WHERE debit_from_date IS NULL OR debit_from_date = '';
