# 141 年度配息報表與股息月曆

Living spec. ADR [141](../docs/adr/141-annual-dividend-report.md)。

## 1. Overview & Requirements

延續 `137-personal-dividend-record`，在既有的年度／月度統計報表新增獨立「配息」分頁，提供個人基金／ETF 全年配息摘要、12 個月互動股息月曆、標的貢獻拆解（桌機 12 月矩陣＋手機卡片）、現金／配息再投資（DRIP）區分，以及配息對實際月均日常支出與退休目標月生活費覆蓋率，並於 `/retirement`（含手機嵌入版）呈現唯讀本年度配息覆蓋進度。零 SQL schema 變更，不涉及共享投資簿。

| ID | Requirement |
|----|-------------|
| FR-001 | 月度／年度統計報表於「投資」之後新增「配息」分頁，共用既有年度切換器查詢當年度與歷史年份 |
| FR-002 | 彙總所選年份內所有未刪除之個人配息紀錄（排除共享投資簿與已刪交易），保留已清倉或事後移除標的之歷史配息（無法解析時依幣別分桶 `__removed__:${currency}` 顯示「已移除標的」） |
| FR-003 | 呈現年度配息摘要：折合台幣總額、各原幣別小計、全年攤提月均（`total / 12`，檢視當年度時另附已過月份 YTD 月均）、總筆數、最高配息月份，以及現金 vs 再投資（DRIP）金額與筆數拆解 |
| FR-004 | 提供 12 個月（1–12 月）互動配息分布柱狀圖與月曆格子，支援點擊切換篩選單月明細或回到全年檢視 |
| FR-005 | 配息明細依 `(date DESC, id DESC)` 呈現入帳日期、標的名稱、原幣別金額、鎖定歷史匯率折合台幣金額（缺漏時回退現行匯率）、`現金`／`再投資` 標籤與自訂備註 |
| FR-006 | 標的拆解依全年 TWD 貢獻由高到低排序並顯示佔比 %；桌機呈現「標的 × 1–12 月＋年度合計＋佔比」矩陣與各原幣／TWD 月度合計列，手機窄螢幕（≥ 375px）採堆疊卡片無頁面水平溢位 |
| FR-007 | 計算並顯示配息對月支出覆蓋率，支援對照「所選年度有支出月份之月均日常支出」與「退休規劃目標月生活費」（`> 0`），進度條上限封頂 100%、數值如實顯示 >100%、缺基準時顯示 `—` 與說明 |
| FR-008 | `/retirement`（桌機與手機 `embedInMore`）於 KPI 列下方呈現唯讀本年度配息覆蓋進度卡片，與報表共用同一覆蓋率定義且不影響原有退休試算引擎 |
| FR-009 | 全部金額欄位遵守全域「隱藏金額」隱私遮罩（`useAmountsVisible()`＋`displayMoney`），並同步跨分頁 `storage` 事件（含 `localStorage.clear()`） |
| FR-010 | 無 SQL schema 變更、無共享投資簿耦合、無新增「投資水箱」概念 |

## 2. Data Model

不新增或修改任何 D1 資料表，唯讀投影自既有 `transactions`、`positions`、`instruments`、`exchange_rates` 與 `retirement_plans`：

- **後端回應（`DividendYearStats`，`apps/web/functions/lib/mcp/dividendYearStats.ts`）**：
  - 根欄位：`year`、`total_twd`、`cash_twd`、`drip_twd`、`payout_count`、`cash_count`、`drip_count`、`month_totals_twd`（`YYYY-MM`）、`totals_by_currency`、`annual_totals_by_currency`、`instruments`、`items`。
  - `DividendInstrumentRow`：`instrument_id`、`label`、`currency`、`total_twd`、`total_native`、`cash_twd`、`drip_twd`、`payout_count`、`share_percent`、`month_twd`、`month_native`（依 `total_twd DESC, label ASC zh-Hant` 排序）。
  - `DividendPayoutItem`：`id`、`date`、`month`、`instrument_id`、`instrument_label`、`currency`、`amount_native`、`amount_twd`、`is_drip`、`description`（依 `date DESC, id DESC` 排序）。
  - 不變式：`total_twd === cash_twd + drip_twd`（採 `currency.js` 防浮點誤差）；`is_drip` 以活躍 `drip-${id.slice(4)}` 買入 ID 判斷，絕不重算 `drip-*`。
- **前端共用衍生模型（`apps/web/src/shared/model/finance/dividendReport.ts`）**：
  - `buildMonthlyDividendSeries(year, data)` → 固定 12 筆 `MonthlyDividendBucket`（`YYYY-01`..`YYYY-12`）。
  - `computeDividendCoverage(...)` → `DividendCoverageSummary`（`annualTotalTwd`、`annualizedMonthlyTwd`、`ytdMonthCount`、`ytdMonthlyTwd`、`peakMonth`、`actualExpense`、`retirementExpense`，所有分母 `<= 0` 回傳 `null`）。

## 3. API & Query Contracts

- **`GET /api/stats/dividend-year?year=YYYY`**（需 `requireUser`，嚴格帳號隔離 `WHERE t.user_id = ?`）：
  - `year` 非 `1970–2100` 精確整數字串回 `400` `{ error: "year 須為 1970–2100 整數" }`。
  - 未登入回 `401`。
  - 成功回 `200` `DividendYearStats` JSON。
- **TanStack Query**：
  - `queryKeys.personal.stats.dividendYear(year)` = `["personal", "stats", "dividend-year", year]`，透過 `useYearStatsQuery(..., "dividend-year")` 存取並受 `queryKeys.personal.stats.all` 統一失效。

## 4. Architecture & ADR Link

決策見 [ADR 141](../docs/adr/141-annual-dividend-report.md)。相關檔案：

- **後端**：`apps/web/functions/lib/mcp/dividendYearStats.ts`、`apps/web/functions/api/stats/dividend-year.ts`
- **共用層**：`apps/web/src/shared/api/queryKeys.ts`、`apps/web/src/shared/lib/{displayMoney,useAmountsVisible,useYearStatsQuery}.ts`、`apps/web/src/shared/model/finance/dividendReport.ts`、`apps/web/src/entities/tank/ui/tankSummaryHelpers.ts`
- **月報「配息」分頁**：`apps/web/src/features/month-report/hooks/useMonthReportWorkspace.ts`、`apps/web/src/features/month-report/ui/{MonthReportTabPanels,MonthReportTableLayout,DividendReportPanel,DividendCalendarChart,DividendInstrumentBreakdown,DividendCoverageCard}.tsx`、`apps/web/src/widgets/month-report/ui/LedgerPanel.tsx`
- **退休規劃銜接**：`apps/web/src/features/retirement-plan/{index.ts,lib/useRetirementWorkspace.ts,ui/DividendCoverageSummaryCard.tsx}`、`apps/web/src/widgets/retirement-workspace/ui/RetirementLayout.tsx`
- **測試**：`dividendYearStats.test.ts`、`dividend-year.api.test.ts`、`dividendReport.test.ts`、`DividendReportPanel.test.tsx`、`DividendCoverageSummaryCard.test.tsx`、`LedgerPanel.test.tsx`
