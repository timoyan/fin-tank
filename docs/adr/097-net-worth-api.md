# ADR 097: Dashboard net worth from independent API

**Date**: 2026-09-24  
**Status**: Accepted  

## Context

After 096 slim sync pull, personal cash/transfer rows are no longer on `GET /api/sync`. Dashboard net worth still summed local `fundingLocations.balance` + portfolio + shared-book equity via `getPersonalNetWorthTwd`. That works only if materialized balances and local portfolio slices stay correct; it cannot re-validate from a full cash ledger. Month KPI and recent strips already used `/api/stats/*`.

## Decision

1. **`GET /api/stats/net-worth`** — authenticated; returns TWD parts `{ tanks, portfolio, shared_books, total }`.
2. **Server computation** — asset funding balances (`listFundingLocations` + classification), personal positions market (`personalPositionsMarketTwd`), shared member equity (`sharedEquityForUser`); reuse existing D1 helpers.
3. **Client** — Dashboard hero and personal `TankSummary` net-worth card via shared `useNetWorthQuery` (`netWorthApi` map + `useReconcileGetQuery`); loading/error on Dashboard; last-good retained. Per-row tank balances stay local (`getTanksWithBalances` / materialized `fundingLocations`).
4. **Unchanged** — `/api/sync`, year/recent stats.

## Consequences

- **Positive**: Hero net worth follows D1 truth after slim pull; same fetch/reconcile pattern as other Dashboard stats.
- **Negative**: Brief lag until fetch; account tank rows still local until a later tanks-list API.
