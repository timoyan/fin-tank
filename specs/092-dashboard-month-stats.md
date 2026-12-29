# 092 Dashboard month cashflow from stats API

Living spec for AI context. ADR: [docs/adr/092-dashboard-month-stats.md](../docs/adr/092-dashboard-month-stats.md)

## Overview & Requirements

Dashboard 「本月收支」三個 KPI（收入／支出／結餘）來自既有 **`GET /api/stats/year`**（當前本地曆年），取當月列。MUST NOT 用本機 `getMonthProjection`／掃全庫 `transactions` 填這三個數字。淨資產、近期流水、共享摘要、`/api/sync` 本相不變。Slim sync／日曆／投資月統計 out of scope。

| ID | Requirement |
|----|-------------|
| FR-001 | KPIs from year stats API, current local year-month row |
| FR-002 | No `getMonthProjection` for those KPIs |
| FR-003 | Exclusions / TWD match month-report (server 091 rules) |
| FR-004 | Visible loading/error; no silent local full-ledger fallback |
| FR-005 | Refetch after personal sync completes post local cash write |
| FR-006 | Net worth / recent / shared / sync pull-push unchanged |
| FR-007 | Same session auth as other personal stats endpoints |

## Data Model

No D1 schema change. Client read model:

| Field | Notes |
|-------|--------|
| monthIncome | TWD from `income_twd` |
| monthExpense | TWD; `-expense_twd` (Dashboard display convention) |
| monthNet | Derived `income − abs(expense)` in UI (API also has `net_twd`) |
| monthStatsLoading / monthStatsError | Soft delayed load; last-good retained on error |

Source: existing YearCashflowStats month row (`month`, `income_twd`, `expense_twd`, `net_twd`).

## Contracts

`GET /api/stats/year?year=YYYY` — unchanged from 091.

- Auth: session
- Body: `{ year, months: [{ month, income_twd, expense_twd, net_twd, investment_pnl_twd, by_category }] }`
- Dashboard uses current local month totals only (`by_category` ignored this phase)
- No new endpoint in 092

## Architecture

- **UI**: `useDashboardWorkspace` → `useYearStatsQuery` + `kpisFromYearStats`; `DashboardWorkspace` surfaces loading/error for 本月收支
- **Shared**: `useYearStatsQuery` / `useSyncReconcileEpoch` (also used by month-report)
- **Sync**: unchanged
- See ADR for year-endpoint reuse, expense sign, and post-sync refetch trade-offs
