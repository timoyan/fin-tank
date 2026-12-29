# 122 日常收支與投資損益分離顯示（Split Operating Cashflow & Investment P&L）

Living spec for AI context. ADR: [docs/adr/122-split-invest-pnl.md](../docs/adr/122-split-invest-pnl.md)

## 1. Overview & Requirements

將個人投資損益（`kind` 為 `dividend`、`fee`、`realized` 以及所屬科目群組名稱為 `投資` 的流水）自「日常月收支（總收入／總支出／當月結餘／儲蓄率／支出結構佔比）」中拆出，避免買賣股票實現損益、手續費或股息扭曲每月生活開銷與儲蓄率，同時在月報表保留「投資」群組明細並於底部／摘要卡片獨立顯示「投資損益」。

| ID | Requirement |
|----|-------------|
| FR-001 | 「投資損益流水」MUST 包含所有 `kind` 為 `"dividend"`、`"fee"`、`"realized"` 的個人交易，以及所屬科目群組名稱為 `"投資"` 的非買賣本金交易（`buy`／`sell` 維持排除於收支與月報之外）。 |
| FR-002 | 後端月度統計（`aggregateMonthStats`）與年度統計（`aggregateYearCashflow`）計算 `income_twd`、`expense_twd`、`net_twd` 時 MUST 排除投資損益流水，並額外回傳 `investment_pnl_twd`（signed TWD）；`by_category` 維持回傳所有非系統科目小計。 |
| FR-003 | 前端月報摘要（`monthReportSummary`）計算 `totalIncome`、`totalExpense`、`netBalance`、`savingsRate` 時 MUST 排除 `groupName === "投資"` 的分群，並回傳 `investmentPnl: number`。 |
| FR-004 | 桌面月報表格（`LedgerTable`）底部 Footer MUST 保留日常四列（當月結餘、總收入、總支出、儲蓄率）並新增第 5 列「投資損益」（`data-testid="month-report-month-invest-pnl"`）。 |
| FR-005 | 窄螢幕月報卡片（`MobileLedgerCards`）當月總覽摘要卡片 MUST 於 `investmentPnl !== 0` 時獨立顯示「投資損益」列（`data-testid="summary-investment-pnl"`）。 |
| FR-006 | 年度收支走勢看板（`calculateYearlyCashflow`、`calculateExpenseBreakdown`）MUST 排除 `groupName === "投資"` 於日常收支柱狀圖與支出結構佔比之外，並提供 `investmentPnl`／`totalInvestmentPnl`。 |

## 2. Data Model

無 D1 資料表 schema 變更，擴充純投影與 API 回傳型別：

| Type | Module | Fields |
|------|--------|--------|
| `MonthStats` | `#fn/mcp/projections` | `month`, `income_twd`, `expense_twd`, `net_twd`, `investment_pnl_twd`, `by_category[]`, `_source` |
| `YearMonthCashflow` | `#fn/mcp/yearStats` | `month`, `income_twd`, `expense_twd`, `net_twd`, `investment_pnl_twd`, `by_category[]` |
| `MonthReportSummary` | `@/features/month-report/lib/monthReportSummary` | `netBalance`, `totalIncome`, `totalExpense`, `savingsRate`, `investmentPnl` |
| `YearlyCashflowSummary` | `@/features/month-report/lib/cashflowChartData` | `totalIncome`, `totalExpense`, `netBalance`, `averageSavingsRate`, `totalInvestmentPnl`, `maxBarValue`, `monthsData[]` |

## 3. API Contracts

### `GET /api/stats/year?year=YYYY` & MCP `get_month_stats`

- `income_twd`、`expense_twd`、`net_twd` 僅計入日常收支（排除系統／初始化科目、`buy`/`sell`，以及 `dividend`/`fee`/`realized` 與 `group_name === "投資"`）。
- `investment_pnl_twd` 聚合當月投資損益淨額（正值為配息／已實現獲利，負值為手續費／已實現虧損）。
- `by_category` 保留所有非系統／初始化且非 `buy`/`sell` 的科目小計，供月報表格（含「投資」分群列）使用。

## 4. Architecture & ADR Link

- **Backend**: `apps/web/functions/lib/mcp/projections.ts` (`isInvestmentPnlForMonthStats`, `aggregateMonthStats`), `apps/web/functions/lib/mcp/yearStats.ts` (`aggregateYearCashflow`).
- **Frontend**: `apps/web/src/features/month-report/lib/monthReportSummary.ts` (`INVESTMENT_REPORT_GROUP_NAME = "投資"`), `buildDynamicGroupsConfig.ts`, `cashflowChartData.ts`, `LedgerTable.tsx`, `MobileLedgerCards.tsx`.
- **ADR**: [docs/adr/122-split-invest-pnl.md](../docs/adr/122-split-invest-pnl.md)
