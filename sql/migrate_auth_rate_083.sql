-- 083 auth attempt windows (safe for existing D1; CREATE IF NOT EXISTS only)
-- Apply: npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_auth_rate_083.sql
-- Local: from apps/web, npx wrangler d1 execute fin-tank-db --local --persist-to=../../.wrangler/state --file=../../sql/migrate_auth_rate_083.sql

CREATE TABLE IF NOT EXISTS auth_rate_buckets (
    bucket_key TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    hit_count INTEGER NOT NULL
);
