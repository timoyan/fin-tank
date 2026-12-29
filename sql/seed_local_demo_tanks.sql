-- Local demo banks + funding_locations + transactions for test@example.com (Timo).
-- Balances are derived from transactions on sync/pull — balance column is metadata only.
-- IMPORTANT: `updated_at` must be > client `last_sync_time` or incremental pull skips rows.
-- Prefer: `bash scripts/seed-local-demo-tanks.sh` (bumps timestamps to Date.now()).

-- Placeholder timestamps (script overwrites with Date.now() after insert).

INSERT OR REPLACE INTO tank_types
  (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'stored_value', '儲值卡', 'asset', 0, 0, 1, 0);

-- Demo category groups / items (stable ids so seed txs resolve in UI)
INSERT OR REPLACE INTO category_groups
  (user_id, id, name, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'group_seed_income', '收入', 1, 0),
  ('user_6bf9ea2175684f2e', 'group_seed_adjust', '調整', 1, 0),
  ('user_6bf9ea2175684f2e', 'group_seed_card', '信用卡', 1, 0);

INSERT OR REPLACE INTO categories
  (user_id, id, group_id, name, type, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'cat_seed_salary', 'group_seed_income', '月薪', 'income', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_extra', 'group_seed_income', '額外收入', 'income', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_opening', 'group_seed_adjust', '期初餘額', 'income', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_cash_adj', 'group_seed_adjust', '現金調整', 'expense', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_topup', 'group_seed_adjust', '儲值', 'income', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_card', 'group_seed_card', '信用卡消費', 'expense', 1, 0);

INSERT OR REPLACE INTO banks
  (user_id, id, name, typical_statement_day, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'bank_first', '第一銀行', 5, 1, 0),
  ('user_6bf9ea2175684f2e', 'bank_fubon', '富邦銀行', 10, 1, 0),
  ('user_6bf9ea2175684f2e', 'bank_cathay', '國泰世華銀行', 15, 1, 0),
  ('user_6bf9ea2175684f2e', 'bank_ctbc', '中國信託', 8, 1, 0);

INSERT OR REPLACE INTO funding_locations
  (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'checking_first', '活存', 'bank_account', 'bank_first', 'TWD', 0, NULL, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'checking_fubon', '活存', 'bank_account', 'bank_fubon', 'TWD', 0, NULL, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'checking_cathay', '活存', 'bank_account', 'bank_cathay', 'TWD', 0, NULL, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'checking_ctbc', '活存', 'bank_account', 'bank_ctbc', 'TWD', 0, NULL, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'cash_usd', '現金 USD', 'cash', NULL, 'USD', 0, NULL, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'cash_twd', '現金 TWD', 'cash', NULL, 'TWD', 0, NULL, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'credit_eva', '國泰長榮極致無限卡', 'credit_card', 'bank_cathay', 'TWD', 0, '7553', 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'credit_cube', '國泰世華CUBE卡', 'credit_card', 'bank_cathay', 'TWD', 0, '6126', 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'stored_starbucks', '星巴克', 'other', NULL, 'TWD', 0, NULL, 1, 1, 0);

INSERT OR REPLACE INTO transactions
  (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id, description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
VALUES
  ('user_6bf9ea2175684f2e', 'seed_demo_cathay_open', '2026-07-01', 'cat_seed_salary', 52000, 'checking_cathay', NULL, '示範：薪轉入帳', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_first_open', '2026-07-02', 'cat_seed_opening', 18000, 'checking_first', NULL, '示範：活存餘額', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_fubon_open', '2026-07-02', 'cat_seed_opening', 8500, 'checking_fubon', NULL, '示範：活存餘額', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_ctbc_open', '2026-07-02', 'cat_seed_opening', 3200, 'checking_ctbc', NULL, '示範：活存餘額', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_usd_open', '2026-07-03', 'cat_seed_extra', 420, 'cash_usd', NULL, '示範：美金現金', 'USD', 0.03125, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_cash_adj', '2026-07-05', 'cat_seed_cash_adj', -385, 'cash_twd', NULL, '示範：現金調整', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_eva_bill', '2026-07-10', 'cat_seed_card', -1092, 'credit_eva', NULL, '示範：信用卡帳單', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_cube_bill', '2026-07-10', 'cat_seed_card', -167, 'credit_cube', NULL, '示範：信用卡帳單', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL),
  ('user_6bf9ea2175684f2e', 'seed_demo_sbux', '2026-07-12', 'cat_seed_topup', 105, 'stored_starbucks', NULL, '示範：儲值', 'TWD', 1.0, 1, 0, 'cash', NULL, NULL);
