-- Additive: portfolio book base currency (TWD|USD).
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_portfolio_book_currency.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_portfolio_book_currency.sql

ALTER TABLE portfolio_books ADD COLUMN currency TEXT NOT NULL DEFAULT 'TWD';
