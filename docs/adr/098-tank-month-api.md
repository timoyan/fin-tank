# ADR 098: Tank monthly details from transactions API

**Date**: 2026-09-24  
**Status**: Accepted  

## Context

After 096 slim sync pull, personal cash/transfer rows are no longer on `GET /api/sync`. The Personal「本月明細」dialog still scanned Zustand `transactions` via `getTankMonthlyDetails`, so historical cash/transfer for a tank looked empty on a fresh or slim cache. Personal「交易流水」already used `GET /api/transactions` with `funding_id` support (090).

## Decision

1. **Reuse `GET /api/transactions`** — dialog requests `funding_id` + current local month `from`/`to`, `limit=100`, no infinite scroll.
2. **`exclude_buy_sell` query** — default `true` when omitted (personal list unchanged). Tank dialog passes `exclude_buy_sell=0` so buy/sell cash legs that touch the tank appear.
3. **Client** — `TankMonthlyDetailsDialog` loads via `useReconcileGetQuery` (sync-epoch refetch); loading/error/empty; transfer titles from local `fundingLocations`; no local cash/transfer fallback for the list body.
4. **Removed** — `features/tank-monthly-details` / `getTankMonthlyDetails` local scan.
5. **Unchanged** — `/api/sync` pull/push; per-row balances / net-worth APIs.

## Consequences

- **Positive**: 本月明細 shows D1 truth for cash/transfer after slim sync; one list loader shared with 090.
- **Negative**: First page only (≤100); invest titles without `position_id` join stay kind/description-based.
