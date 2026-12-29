-- Local demo schedules for test@example.com (user_6bf9ea2175684f2e).
-- Depends on tanks／categories／instruments from seed_local_demo_tanks + loans_portfolio.
-- start_date 設 2026-01-01，月曆可見當月發生日；額外排程供列表 scroll smoke test。

INSERT OR REPLACE INTO category_groups
  (user_id, id, name, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'group_seed_fixed', '固定支出', 1, 0);

INSERT OR REPLACE INTO categories
  (user_id, id, group_id, name, type, updated_at, is_deleted)
VALUES
  ('user_6bf9ea2175684f2e', 'cat_seed_phone', 'group_seed_fixed', '手機費', 'expense', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_rent', 'group_seed_fixed', '租金', 'expense', 1, 0),
  ('user_6bf9ea2175684f2e', 'cat_seed_sub', 'group_seed_fixed', '訂閱', 'expense', 1, 0);

INSERT OR REPLACE INTO schedules
  (user_id, id, name, kind, amount, category_id, source_funding_id, dest_funding_id, currency,
   frequency, interval, interval_years, interval_months, interval_weeks, interval_days,
   day_of_month, weekday, month_of_year, start_date, end_date, timezone,
   instrument_id, rule_model, is_paused, legacy_status, updated_at, is_deleted)
VALUES
  -- v2 收支：每月 25 日手機費
  ('user_6bf9ea2175684f2e', 'sched_seed_phone', '示範：手機費', 'cash', -799,
   'cat_seed_phone', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   25, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),

  -- v2 收支：已暫停租金
  ('user_6bf9ea2175684f2e', 'sched_seed_rent_paused', '示範：租金（已暫停）', 'cash', -18000,
   'cat_seed_rent', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   1, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 1, NULL, 1, 0),

  -- v2 轉帳：國泰 → 富邦
  ('user_6bf9ea2175684f2e', 'sched_seed_xfer', '示範：轉帳到富邦', 'transfer', 3000,
   'system-transfer', 'checking_cathay', 'checking_fubon', 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   10, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),

  -- v2 投資買入：定期買 0050
  ('user_6bf9ea2175684f2e', 'sched_seed_buy_0050', '示範：定期買 0050', 'invest_buy', 2000,
   'system-buy', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   5, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   'inst_seed_0050', 'v2', 0, NULL, 1, 0),

  -- 額外 v2 排程（列表 scroll／月曆多筆 smoke）
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_01', '示範：Netflix', 'cash', -390,
   'cat_seed_sub', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   2, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_02', '示範：Spotify', 'cash', -149,
   'cat_seed_sub', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   3, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_03', '示範：iCloud', 'cash', -90,
   'cat_seed_sub', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   4, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_04', '示範：健身房', 'cash', -1200,
   'cat_seed_sub', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   6, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_05', '示範：水電瓦斯', 'cash', -850,
   'cat_seed_phone', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   7, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_06', '示範：網路費', 'cash', -699,
   'cat_seed_phone', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   8, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_07', '示範：保險費', 'cash', -2100,
   'cat_seed_rent', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   12, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_08', '示範：儲蓄轉帳', 'transfer', 5000,
   'system-transfer', 'checking_cathay', 'checking_fubon', 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   15, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_09', '示範：小孩學費', 'cash', -6800,
   'cat_seed_rent', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   18, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_10', '示範：停車月租', 'cash', -2500,
   'cat_seed_phone', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   20, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_11', '示範：書報雜費', 'cash', -320,
   'cat_seed_sub', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   22, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),
  ('user_6bf9ea2175684f2e', 'sched_seed_extra_12', '示範：年費分攤', 'cash', -450,
   'cat_seed_sub', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   28, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei',
   NULL, 'v2', 0, NULL, 1, 0),

  -- legacy 待重建（不會自動入帳）
  ('user_6bf9ea2175684f2e', 'sched_seed_legacy', '示範：舊規則對照', 'cash', -500,
   'cat_seed_phone', 'checking_cathay', NULL, 'TWD',
   'monthly', 1, 0, 0, 0, 0,
   15, NULL, NULL, '2024-01-01', NULL, 'Asia/Taipei',
   NULL, 'legacy', 0, 'pending', 1, 0);
