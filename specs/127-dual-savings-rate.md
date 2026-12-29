# 127 雙儲蓄率追蹤（廣義儲蓄率與流動性儲蓄率）

Living spec for AI context. ADR: [docs/adr/127-dual-savings-rate.md](../docs/adr/127-dual-savings-rate.md)

## 1. Overview & Requirements

將月度／年度統計原本單一的「儲蓄率」拆為 **廣義儲蓄率**（納入房貸本金償還與勞退自提，確認長期財富累積速度）與 **流動性儲蓄率**（只看現金留存與個人股票／基金淨投入，確保緊急預備金與可運用現金流健康），並提供一致的四項組成拆解，維持個人帳本邊界且零 D1 schema 變動。

| ID | Requirement |
|----|-------------|
| FR-001 | 月度與年度統計 MUST 同時計算並顯示 **廣義儲蓄率** 與 **流動性儲蓄率**（分母 `<= 0` 時顯示 `"-"`）。 |
| FR-002 | **流動性儲蓄金額** MUST 等於當期日常收支結餘（`totalIncome - totalExpense`，天然含現金留存加上個人股票／基金淨投入且不含投資損益），並拆分為 **現金留存** 與 **股票／基金淨投入**。 |
| FR-003 | **廣義儲蓄金額** MUST 等於 `流動性儲蓄金額 + 房貸本金償還 + 勞退自提金額`。 |
| FR-004 | 房貸本金 MUST 自動取自非軟刪個人 `kind === "mortgage"` 貸款（含年內已清償 `paid_off` 與提前還本，排除 `投資` 群組）之 `principal_category_id` 流水；勞退自提優先取自名稱含「勞退自提」之實際流水，當月無流水且 `totalIncome > 0` 時自動以啟用中退休規劃之 `monthlySalary * voluntaryRatePct / 100` 補計。 |
| FR-005 | 當勞退自提屬於正收入群組內扣項（例如 `薪資明細`）或採退休設定補計時，`broadIncomeTwd` MUST 加回該筆自提以避免分母偏低產生 >100% 失真；獨立支出群組內的勞退自提不重複加回分母。 |
| FR-006 | 升級月度統計全域畫面（年度收支走勢看板 KPI 與全長／選定月拆解、桌面 12 個月報表 6 列 sticky Footer＋tooltip、手機當月摘要卡片＋44px 一鍵展開拆解、柱狀圖 SVG `<title>`）；首版不變動 `/dashboard` 總覽頂帶或新增目標百分比設定。 |
| FR-007 | 非房貸貸款（`personal_credit`／`other`）、`投資` 群組損益、雇主 6% 與共享帳本／共享投資簿 MUST 排除於個人雙儲蓄率之外。 |
| FR-008 | 所有日常收支與股票／基金買賣流量於進入計算前 MUST 依統一規則換算為 TWD。 |

## 2. Data Model

無 D1 schema 變動；全部為 `@/features/month-report` 前端純投影型別：

| Type | Module | Fields |
|------|--------|--------|
| `VoluntaryPensionSource` | `@/features/month-report` | `"transaction" \| "retirement_plan" \| "none"` |
| `DualSavingsContext` | `@/features/month-report` | `mortgagePrincipalCategoryIds`, `voluntaryPensionCategoryIds`, `fallbackMonthlyVoluntaryPensionTwd`, `investNetTwdByMonth` |
| `DualSavingsBreakdown` | `@/features/month-report` | `liquiditySavingsTwd`, `cashRetentionTwd`, `investNetTwd`, `mortgagePrincipalTwd`, `voluntaryPensionTwd`, `voluntaryPensionSource`, `broadSavingsTwd`, `liquidityIncomeTwd`, `broadIncomeTwd` |
| `MonthReportSummary` | `lib/monthReportSummary` |既有欄位＋`savingsRate`（相容別名）、`broadSavingsRate`、`liquiditySavingsRate`、`savingsBreakdown` |
| `MonthlyCashflowBarData` / `YearlyCashflowSummary` | `lib/cashflowChartData` | 既有欄位＋`broadSavingsRate` / `liquiditySavingsRate` / `savingsBreakdown` 及年合計 `averageBroadSavingsRate` / `averageLiquiditySavingsRate` / `yearlySavingsBreakdown` |

## 3. Projection & UI Contracts

- **Pure Projection API**（`@/features/month-report`）：
  - `buildDualSavingsContext({ loans, categories, retirementPlans, investRows })`
  - `computeDualSavingsMonth({ groupsConfig, monthData, totalIncome, totalExpense, context?, monthKey? })`
  - `monthReportSummary(groupsConfig, monthData, dualSavingsContext?, monthKey?)`
  - `calculateYearlyCashflow(months, projections, groupsConfig, dualSavingsContext?)`
- **Canonical Test Anchors**：
  - `MonthCashflowDashboard`: `dashboard-kpi-broad-savings-rate`, `dashboard-kpi-liquidity-savings-rate`, `dashboard-savings-breakdown-toggle`, `dashboard-savings-breakdown`
  - `LedgerTable`: 6 sticky footer rows (`month-report-month-totals`, `month-report-month-income`, `month-report-month-expense`, `month-report-month-broad-savings`, `month-report-month-liquidity-savings`, `month-report-month-invest-pnl`) + 4-component hover `title` tooltips
  - `MobileLedgerCards`: `summary-broad-savings-rate`, `summary-liquidity-savings-rate`, `summary-savings-breakdown-toggle` (`minHeight: var(--ft-touch-min)`), `summary-savings-breakdown`
  - `CashflowBarChart`: SVG `<title>` includes `廣義儲蓄率` and `流動性儲蓄率`
  - `SavingsBreakdownDetails`: shared pure presentational component using semantic `<dl>/<dt>/<dd>` and `--ft-wash-subtle` / `--ft-*` tokens

## 4. Architecture & ADR Link

- **Logic & Hooks**：`apps/web/src/features/month-report/report.types.ts`, `lib/dualSavings.ts`, `lib/monthReportSummary.ts`, `lib/cashflowChartData.ts`, `hooks/useMonthReportWorkspace.ts`, `index.ts`
- **UI**：`apps/web/src/features/month-report/ui/SavingsBreakdownDetails.tsx`, `MonthCashflowDashboard.tsx`, `LedgerTable.tsx`, `MobileLedgerCards.tsx`, `CashflowBarChart.tsx`, `MonthReportTabPanels.tsx`
- **ADR**：[docs/adr/127-dual-savings-rate.md](../docs/adr/127-dual-savings-rate.md)
