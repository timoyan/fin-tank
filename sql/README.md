# SQL 腳本索引

本地日常：**`yarn db:local:reset`**（`schema_reset.sql` → `schema.sql`）。  
新庫不要再跑根目錄的 `migrate_*.sql`——那些變更已合進 `schema.sql`。

`funding_locations.balance` 已在 schema（089 物化水位）。既有庫補齊靠客戶端／強制再同步重建後 push，**不是**新 DDL migrate。

## 作用中

| 檔案 | 何時用 |
|------|--------|
| [`schema.sql`](./schema.sql) | 唯一基準 schema（`yarn db:local:init`） |
| [`migrate_retirement_v1.sql`](./migrate_retirement_v1.sql) | 既有遠端 D1 補個人退休試算三張資料表（`retirement_plans`／`retirement_external_assets`／`retirement_cashflow_events`） |
| [`migrate_retirement_v2_targets.sql`](./migrate_retirement_v2_targets.sql) | 既有已跑過 v1 之 D1 補目標計算模式／SWR／年金扣除／目標金額欄位（125） |
| [`migrate_password_reset_086.sql`](./migrate_password_reset_086.sql) | 既有遠端 D1 補 `password_reset_tokens`（086） |
| [`migrate_auth_rate_083.sql`](./migrate_auth_rate_083.sql) | 既有遠端 D1 補 `auth_rate_buckets`（083 登入／註冊／忘記密碼次數） |
| [`schema_reset.sql`](./schema_reset.sql) | 清空後重建（含舊 `tanks`／`trip*`／`bank_statement_profiles` 的 DROP） |
| [`seed.sql`](./seed.sql) | 官方 seed，預設空；勿灌無 `user_id` 的列 |
| [`seed_local_demo_tanks.sql`](./seed_local_demo_tanks.sql) | 本機 demo（`yarn db:local:seed:demo`／`scripts/seed-local-demo.mjs`） |
| [`seed_local_demo_loans_portfolio.sql`](./seed_local_demo_loans_portfolio.sql) | 同上，貸款＋持倉 |
| [`seed_local_demo_schedules.sql`](./seed_local_demo_schedules.sql) | 同上，排程 |

根目錄剩下的 `migrate_*.sql` 只給**不能 wipe 的舊遠端 D1** 補欄／補表。已 reset 或已套過的環境不要重跑。`package.json` 的 `db:local:migrate:funding` 同理，本機優先 reset。

## 不要提交

| 檔案 | 原因 |
|------|------|
| `_tmp_test_user.sql` | `create-local-test-user.mjs` 產物，含密碼雜湊；已 gitignore |
| `_tmp_demo_bump.sql` | `seed-local-demo.mjs` 產物（`updated_at` bump）；已 gitignore |

## 對帳單解析殘留（045）

新庫：`schema.sql` 已無 `bank_statement_profiles`，`banks` 亦無解析欄。  
既有庫：產品發佈「不再讀寫規則」之後，再跑 [`migrate_drop_statement_remnants.sql`](./migrate_drop_statement_remnants.sql)（先產品、後 DROP）。欄已刪則略過該 `ALTER`。
