-- Additive D1 migration for 125-retirement-target-modes
-- Safe to run once on databases that already ran migrate_retirement_v1.sql.

ALTER TABLE retirement_plans ADD COLUMN target_mode TEXT NOT NULL DEFAULT 'living_expense';
ALTER TABLE retirement_plans ADD COLUMN swr_pct REAL NOT NULL DEFAULT 4.0;
ALTER TABLE retirement_plans ADD COLUMN deduct_pensions_from_target INTEGER NOT NULL DEFAULT 0;
ALTER TABLE retirement_plans ADD COLUMN target_monthly_passive_income_twd REAL NOT NULL DEFAULT 60000;
ALTER TABLE retirement_plans ADD COLUMN target_final_asset_twd REAL NOT NULL DEFAULT 10000000;
ALTER TABLE retirement_plans ADD COLUMN final_asset_checkpoint TEXT NOT NULL DEFAULT 'life_expectancy';
