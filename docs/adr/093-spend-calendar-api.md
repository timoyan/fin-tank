# ADR 093: Month-report spend calendar from API

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

Month-report「日曆」still grouped `state.transactions` with spend-calendar filters (include transfers; exclude soft-delete, buy/sell, 系統／初始化). That blocked slim personal-tx-sync after 090–092 moved list, year-stats, and Dashboard KPIs off the full local cash ledger. Year stats cannot feed the calendar: they drop transfers and have no per-day rows. The personal list API caps at 100/page and does not apply 系統／初始化 exclusion.

## Decision

1. **`GET /api/stats/calendar?month=YYYY-MM`** — authenticated; returns `{ month, items[] }` for that calendar month under spend-calendar filter semantics (transfers kept).
2. **`listSpendCalendarMonth`** — D1 range query + buy/sell/soft-delete filters; join category/group; drop `isExcludedFromMonthStats`; hard cap (2000) with 413 on overflow (no silent truncation).
3. **`SpendCalendarGrid`** fetches on visible `calendarMonth` + `useSyncReconcileEpoch` post-sync; groups `items` by date client-side; visible loading/error; last-good retained; never rebuilds from full local `transactions`.
4. **Unchanged this phase** — 收支 year-stats, invest/bank tabs, `/api/sync` personal transaction pull/push.

## Consequences

- **Positive**: Calendar matches server truth for the visible month; transfers remain visible per product caption; one request per month navigation; aligns with 090–092 “API for read” path.
- **Negative**: Brief lag until sync+refetch after a local write; very busy months over the hard cap error instead of paging; invest/bank tabs and recent Dashboard lists still use local txs until later phases.
