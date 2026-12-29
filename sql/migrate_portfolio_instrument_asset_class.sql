-- Additive: portfolio instrument asset_class (stock|etf|fund).
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_portfolio_instrument_asset_class.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_portfolio_instrument_asset_class.sql

ALTER TABLE portfolio_instruments ADD COLUMN asset_class TEXT NOT NULL DEFAULT 'stock';
