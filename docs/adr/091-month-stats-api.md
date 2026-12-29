# ADR 091: Personal month-report year stats from API

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

Personal「月度統計」收支看板 and category ledger projections used `getYearProjections` over the full Zustand transaction list filled by incremental sync. As history grew, opening the report scanned the entire local ledger. Product wanted server-side aggregation for those numbers without shrinking `/api/sync`.

## Decision

1. **`GET /api/stats/year?year=YYYY`** — authenticated; one D1 year-range query; returns 12 months of operating `income_twd` / `expense_twd` / `net_twd`, separate `investment_pnl_twd`, plus `by_category` (signed TWD per category_id). Aggregation reuses MCP `toTwd` / `isExcludedFromMonthStats` / `isInvestmentPnlForMonthStats` and matches Web projection exclusions (soft-delete, transfers, buy/sell, 系統／初始化; 投資群組與已實現損益／股息／手續費拆入 `investment_pnl_twd`).
2. **`useMonthReportWorkspace`** loads projections only from that endpoint; MonthCashflowDashboard, LedgerTable/CSV, and MobileLedgerCards share the same mapped `projections`. No `getYearProjections(localStore)` for those numbers.
3. **Loading / error**: visible status/alert; on failure keep last-good projections (may be prior year after a failed year switch) and show an error banner — never silently fall back to a local full-ledger scan.
4. **Refetch** on `reportYear` change and when local `transactions` identity changes (post-write); sync scope/rhythm unchanged.
5. **Out of scope**: spend calendar, personal/shared invest month stats, native — remain on local store until a later feature.

## Consequences

- **Positive**: Report numbers come from D1 for the selected year; UI no longer needs a complete local history to draw the cashflow dashboard/table; one request per year.
- **Negative**: Brief loading / possible stale last-good after a failed year switch; calendar and invest tabs still scan local txs; MCP `get_month_stats` schema left as-is (shared helpers only where reused).
