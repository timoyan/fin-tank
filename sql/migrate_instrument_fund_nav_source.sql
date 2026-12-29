-- Add fund NAV data-source link fields to personal instruments.
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_instrument_fund_nav_source.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_instrument_fund_nav_source.sql

ALTER TABLE instruments ADD COLUMN data_source_provider TEXT;
ALTER TABLE instruments ADD COLUMN data_source_code TEXT;
ALTER TABLE instruments ADD COLUMN last_synced_nav_date TEXT;
