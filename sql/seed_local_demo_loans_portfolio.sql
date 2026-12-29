-- Local demo loans + personal portfolio for Timo (user_6bf9ea2175684f2e).
-- Depends on tanks from sql/seed_local_demo_tanks.sql (debit_funding_id = checking_cathay).
-- Prefer: `bash scripts/seed-local-demo-tanks.sh` (also seeds this file + bumps updated_at).

INSERT OR REPLACE INTO category_groups
  (user_id, id, name, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'group_seed_loan', '貸款', 1, 0),
  ('user_6bf9ea2175684f2e', 'group_seed_invest', '投資', 1, 0);

INSERT OR REPLACE INTO categories
  (user_id, id, group_id, name, type, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'cat_seed_loan_int', 'group_seed_loan', '貸款利息', 'expense', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_loan_prin', 'group_seed_loan', '貸款本金', 'expense', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_dividend', 'group_seed_invest', '股息', 'income', 1, 0);

-- debit_from_date 設較晚，避免本地 sync 立刻補登多期扣款
INSERT OR REPLACE INTO loans
  (user_id, id, name, kind, currency, original_principal, balance, payment_amount,
   term_months, payment_day, debit_funding_id, interest_category_id, principal_category_id,
   fee_category_id, start_date, end_date, grace_end_date, debit_from_date, status, note,
   updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'loan_seed_mortgage', '示範：房貸', 'mortgage', 'TWD',
   3500000, 3280000, 18500, 240, 5, 'checking_cathay',
   'cat_seed_loan_int', 'cat_seed_loan_prin', NULL,
   '2024-06-01', '2044-05-31', NULL, '2026-12-01', 'open', '本地示範房貸（尚未開始自動扣款）',
   1, 0),
  ('user_6bf9ea2175684f2e', 'loan_seed_credit', '示範：信貸', 'personal_credit', 'TWD',
   200000, 156000, 6200, 36, 15, 'checking_cathay',
   'cat_seed_loan_int', 'cat_seed_loan_prin', NULL,
   '2025-01-01', '2028-01-01', NULL, '2026-12-01', 'open', '本地示範信貸',
   1, 0);

INSERT OR REPLACE INTO loan_rate_periods
  (user_id, id, loan_id, effective_from, annual_rate_pct, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'loanrate_seed_mortgage', 'loan_seed_mortgage', '2024-06-01', 2.15, 1, 0),
  ('user_6bf9ea2175684f2e', 'loanrate_seed_credit', 'loan_seed_credit', '2025-01-01', 4.8, 1, 0);

INSERT OR REPLACE INTO instruments
  (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'inst_seed_0050', '0050', '元大台灣50', 'TWD', 'etf', 185.5, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'inst_seed_2330', '2330', '台積電', 'TWD', 'stock', 980, 1, 1, 0),
  ('user_6bf9ea2175684f2e', 'inst_seed_006208', '006208', '富邦台50', 'TWD', 'etf', 92.3, 1, 1, 0);

INSERT OR REPLACE INTO positions
  (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'pos_inst_seed_0050', 'inst_seed_0050', 20, 3600, 1, 0),
  ('user_6bf9ea2175684f2e', 'pos_inst_seed_2330', 'inst_seed_2330', 5, 4500, 1, 0),
  ('user_6bf9ea2175684f2e', 'pos_inst_seed_006208', 'inst_seed_006208', 30, 2700, 1, 0);

-- 對應買入流水（扣國泰活存）；category 用系統買入
INSERT OR REPLACE INTO transactions
  (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id, description,
   currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
VALUES
  ('user_6bf9ea2175684f2e', 'seed_demo_buy_0050', '2026-07-15', 'system-buy', -3600,
   'checking_cathay', NULL, '示範：買入 0050', 'TWD', 1.0, 1, 0, 'buy', 'pos_inst_seed_0050', 20),
  ('user_6bf9ea2175684f2e', 'seed_demo_buy_2330', '2026-07-16', 'system-buy', -4500,
   'checking_cathay', NULL, '示範：買入 2330', 'TWD', 1.0, 1, 0, 'buy', 'pos_inst_seed_2330', 5),
  ('user_6bf9ea2175684f2e', 'seed_demo_buy_006208', '2026-07-18', 'system-buy', -2700,
   'checking_cathay', NULL, '示範：買入 006208', 'TWD', 1.0, 1, 0, 'buy', 'pos_inst_seed_006208', 30);
