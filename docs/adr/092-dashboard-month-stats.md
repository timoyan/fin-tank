# ADR 092: Dashboard month cashflow from year stats API

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

Dashboard 「本月收支」(income / expense / net) still projected over the full Zustand `transactions` cache via `getMonthProjection`. That blocked the agreed slim personal-tx-sync landing order (Dashboard first, then calendar / invest / balance rebuild, then slim sync pull). 091 already exposed `GET /api/stats/year` for month-report.

## Decision

1. **Reuse `GET /api/stats/year?year=<currentLocalYear>`** — pick the current local `YYYY-MM` row’s `income_twd` / `expense_twd`; no new month-only public API.
2. **Expense sign** — map non-negative API `expense_twd` → negative `monthExpense` so existing `DashboardWorkspace` `Math.abs` / 結餘 math stays unchanged.
3. **`useYearStatsQuery` + `useSyncReconcileEpoch`** — shared fetch (delayed soft loading, last-good on error, cancel/gen invalidation) and post-write refetch after `syncing→synced` when local `transactions` identity changes; Dashboard and month-report both use these hooks.
4. **No local KPI fallback** — never call `getMonthProjection` for the three month figures; visible loading/error; retain last-good on failure.
5. **Unchanged this phase** — net worth, recent cash/invest lists, shared books, `/api/sync` personal transaction pull/push.

## Consequences

- **Positive**: Dashboard month KPIs match server aggregates (same exclusions/TWD as month-report); local cache staleness no longer drives those three numbers; one year-stats request on Dashboard mount; shared reconcile/fetch logic reduces drift with 091.
- **Negative**: Brief lag until sync+refetch after a local write; KPIs depend on network/stats availability (last-good + error banner); recent lists still scan local txs until a later phase.
