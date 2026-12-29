# ADR 095: Dashboard recent cash & invest lists from API

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

Dashboard「近期交易流水」與「近期投資流水」still called `listRecentDashboardTransactions` / `listRecentDashboardInvestRows` over the full local `transactions` cache. After 090–094 moved list, year stats, month KPIs, calendar, and invest month stats to server reads, these two strips remained a blocker for slim personal cash sync pull. The personal list API lacks invest join fields (instrument label, quantity) and always excludes buy/sell.

## Decision

1. **`GET /api/stats/recent?limit=`** — authenticated; returns `{ cash[], invest[] }` (default limit 5, max 20) in one response.
2. **Filters** — cash: not soft-deleted, kind not in invest set; invest: invest kinds only, join position→instrument for label; both ordered `date DESC, updated_at DESC, id DESC`.
3. **Client** — `useDashboardWorkspace` fetches via `useReconcileGetQuery` with identity `[transactions, instruments, positions]`; loading/error on both strips; last-good retained; no local full-ledger rebuild for the strips.
4. **Unchanged** — month KPI year-stats, net worth, shared books, `/api/sync` pull/push.

## Consequences

- **Positive**: Dashboard recent strips match server truth without scanning local cash+invest ledger; one mount request; unblocks later slim cash pull.
- **Negative**: Brief lag until sync+refetch; local helper functions may remain for tests but are unused by Dashboard.
