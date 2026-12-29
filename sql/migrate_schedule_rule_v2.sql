-- Add schedule v2 markers: rule_model / is_paused / legacy_status.
-- Local:
--   npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state --file=./sql/migrate_schedule_rule_v2.sql
-- Remote:
--   npx wrangler d1 execute fin-tank-db --remote --file=./sql/migrate_schedule_rule_v2.sql
-- Fresh local DBs: prefer yarn db:local:reset (columns are in schema.sql).

ALTER TABLE schedules ADD COLUMN rule_model TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE schedules ADD COLUMN is_paused INTEGER NOT NULL DEFAULT 0;
ALTER TABLE schedules ADD COLUMN legacy_status TEXT;
