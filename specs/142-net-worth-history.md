# 142 淨資產時間軸走勢圖（Net Worth History）

Living spec. ADR [142](../docs/adr/142-net-worth-history.md)。

## 1. Overview & Requirements

在既有的統計報表於「配息」之後新增「資產」分頁，提供個人淨資產跨月時間軸走勢圖（`近 6 個月`／`近 12 個月`／`全部`）、月增減與區間累積 KPI、資產配置結構變化（資產型水箱／個人持倉／共享投資權益／進行中貸款餘額）及響應式月度快照明細。頁面讀取採純 `SELECT`（零即時計算）；每月 1 號 00:05（`Asia/Taipei`）由獨立排程 Worker `apps/cron` 自動替所有帳號封存上個月快照，並支援頁面手動「立即拍攝／更新本月快照」及置中彈窗補登／編修／刪除歷史與當月快照。

| ID | Requirement |
|----|-------------|
| FR-001 | 於 `LedgerPanel`（支援 `page` 與 `report` 覆蓋層）在「配息」後新增「資產」分頁，共用工具列與關閉／返回體驗 |
| FR-002 | 每筆月度快照以 `(user_id, year_month)`（台北時區 `YYYY-MM`）為唯一鍵，記錄 `tanks_twd`、`portfolio_twd`、`shared_books_twd`、`loans_twd`、`source`（`auto`｜`manual`）與 `captured_at` |
| FR-003 | 水箱僅計入 `classification === 'asset'`（排除信用卡負債水箱），持倉與共享投資權益沿用總覽規則與現行匯率，不新增「投資水箱」，不混入共享帳本日常分帳 |
| FR-004 | 主曲線預設為 `tanks_twd + portfolio_twd + shared_books_twd`（對齊總覽「淨資產總計」）；當區間內任一快照 `loans_twd > 0` 時提供「扣除貸款餘額（資產 − 貸款）」切換開關與並列貸款明細 |
| FR-005 | `GET /api/stats/net-worth-history` 嚴格純讀取；`apps/cron` 於每月 1 號 00:05（`Asia/Taipei`）呼叫 `POST /api/internal/cron/net-worth-snapshot` 封存所有使用者上個台北曆月（`WHERE source = 'auto'`，絕不覆寫 `'manual'` 紀錄；非 1 號預設略過） |
| FR-006 | 提供「立即拍攝本月快照」／「立即更新本月快照」（`POST /api/stats/net-worth-history`），並以共用 `DialogShell`（`layer="dialog"`）置中彈窗支援手動補登／編修／刪除歷史或當月快照（禁止未來月份） |
| FR-007 | 提供 `6m`／`12m`／`all` 時間區間切換、互動式 SVG 時間軸圖表（月曆比例 X 軸真實保留缺漏月、支援負值 `0` 基準線、單點引導狀態、節點點擊與鍵盤檢視）以及 3 張成長 KPI 卡片 |
| FR-008 | 提供月度資產配置堆疊視覺與響應式明細（`hidden md:block` 桌機表＋`block md:hidden` ≥ 375px 手機卡片零水平溢位） |
| FR-009 | 全數金額遵守 `useAmountsVisible()` 全域隱藏金額遮罩與跨分頁同步，金額計算採 `currency.js` 避免浮點誤差 |
| FR-010 | 使用者端點強制 `requireUser()` 與 `user_id` 隔離；內部排程端點強制 SHA-256 固定時間 `Bearer CRON_SECRET` 驗證（未設回 `503`）且生產環境忽略請求內 `now_ms` |

## 2. Data Model

- **D1 資料表 `net_worth_snapshots`**（`sql/schema.sql`、`sql/schema_reset.sql`、增量遷移 `sql/migrate_net_worth_snapshots_142.sql`）：
  - 主鍵：`PRIMARY KEY (user_id, year_month)`，索引 `idx_net_worth_snapshots_user_month(user_id, year_month)`。
  - 欄位：`tanks_twd`（允許負數）、`portfolio_twd >= 0`、`shared_books_twd >= 0`、`loans_twd >= 0`（取自 `loans WHERE user_id = ? AND is_deleted = 0 AND status = 'open'` 依各幣別 `toTwd` 累加）、`source`（`'auto'`｜`'manual'`）、`captured_at`（epoch ms）。
  - 衍生欄位：`total_twd = tanks + portfolio + shared_books`、`net_after_loans_twd = total_twd - loans_twd`。
- **前端純衍生模型（`apps/web/src/shared/model/finance/netWorthHistory.ts`）**：
  - `filterSnapshotsByRange`（`6m`／`12m`／`all`）、`computePeriodSummary`、`computeAllocationSlices`、`computeTimelineCoords`（`minWidth` 不固定 320，375px 無內部水平捲動）。

## 3. API & Query Contracts

- **`GET /api/stats/net-worth-history`**（需登入）：純讀取，回傳 `200 { current_month, snapshots }`（依 `year_month ASC`）。
- **`POST /api/stats/net-worth-history`**（需登入）：無條件重算台北當月即時快照並以 `source = 'auto'` 寫入，回傳 `200 { current_month, snapshot }`。
- **`PUT /api/stats/net-worth-history/:month`**（需登入）：驗證 `:month`（`1970-01`..`2100-12` 且 `<= currentTaipeiMonth()`）與數值界線，以 `source = 'manual'` 寫入，回傳 `200 { snapshot }`（不合法 `400`）。
- **`DELETE /api/stats/net-worth-history/:month`**（需登入）：刪除 `WHERE user_id = ? AND year_month = ?`，回傳 `200 { ok: true }`（不存在 `404`）。
- **`POST /api/internal/cron/net-worth-snapshot`**（`Bearer CRON_SECRET`，未設回 `503`、錯誤回 `401`）：選填 `{ target_month?, force?, now_ms? }`（`now_ms` 僅 `IS_TEST === "1"` 採信）；非台北 1 號且無 `force`／`target_month` 回 `200 { skipped: true, ... }`，否則依 `target_month ?? previousTaipeiMonth(nowMs)` 批次寫入所有使用者。
- **TanStack Query**：`queryKeys.personal.stats.netWorthHistory` = `["personal", "stats", "net-worth-history"]`；透過 `useNetWorthHistoryQuery(enabled)` 隨「資產」分頁掛載懶查詢，變更成功以 `queryClient.setQueryData` 更新快取。

## 4. Architecture & ADR Link

決策見 [ADR 142](../docs/adr/142-net-worth-history.md)。相關檔案：

- **SQL**：`sql/schema.sql`、`sql/schema_reset.sql`、`sql/migrate_net_worth_snapshots_142.sql`
- **後端 Pages Functions**：`apps/web/functions/lib/mcp/{netWorth,netWorthHistory}.ts`、`apps/web/functions/api/stats/{net-worth-history,net-worth-history/[month]}.ts`、`apps/web/functions/api/internal/cron/net-worth-snapshot.ts`
- **Cron Worker (`@fin-tank/cron`)**：`apps/cron/{package.json,tsconfig.json,wrangler.toml}`、`apps/cron/src/index.ts`、root `package.json`（`dev:cron`、`deploy:cron`）
- **前端共用層**：`apps/web/src/shared/api/queryKeys.ts`、`apps/web/src/shared/model/finance/netWorthHistory.ts`、`apps/web/src/shared/lib/useNetWorthHistoryQuery.ts`
- **月報「資產」分頁**：`apps/web/src/features/month-report/{index.ts,ui/MonthReportTabPanels.tsx,ui/NetWorthHistoryPanel.tsx,ui/NetWorthTimelineChart.tsx,ui/NetWorthAllocationChart.tsx,ui/NetWorthSnapshotList.tsx,ui/NetWorthSnapshotForm.tsx}`、`apps/web/src/widgets/month-report/ui/LedgerPanel.tsx`
- **一次性歷史水箱回填 CLI（選用）**：`apps/web/functions/lib/mcp/netWorthTankBackfill.ts`、`scripts/backfill-net-worth-tanks.ts`、`package.json`（`npx yarn db:backfill:net-worth-tanks`）：預設 dry-run，依 `transactions`＋`bank_bill_payments` 順推各過去月底資產水箱 `tanks_twd`（`portfolio_twd = shared_books_twd = loans_twd = 0`、`source = 'manual'`），以 `INSERT OR IGNORE` 絕不覆寫既有快照並排除當月與未來月份
- **測試**：`netWorthHistory.test.ts`（後端＆前端）、`netWorthTankBackfill.test.ts`、`net-worth-history.api.test.ts`、`net-worth-snapshot.api.test.ts`、`apps/cron/src/index.test.ts`、`queryKeys.test.ts`、`useNetWorthHistoryQuery.test.tsx`、`NetWorthSnapshotForm.test.tsx`、`NetWorthHistoryPanel.test.tsx`、`LedgerPanel.test.tsx`
