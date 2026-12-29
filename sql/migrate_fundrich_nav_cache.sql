-- Cross-user Fundrich NAV day-cache keyed by fundId (specs/025-fundrich-nav-source).
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_fundrich_nav_cache.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_fundrich_nav_cache.sql

DROP TABLE IF EXISTS fundrich_nav_cache;

CREATE TABLE IF NOT EXISTS fundrich_nav_cache (
    fund_id TEXT PRIMARY KEY NOT NULL,
    nav REAL NOT NULL,
    nav_date TEXT NOT NULL,
    currency TEXT NOT NULL,
    fund_name TEXT,
    fetched_on TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);
