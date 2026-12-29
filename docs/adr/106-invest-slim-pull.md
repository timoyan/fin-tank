# ADR 106: Invest slim sync pull

**Date**: 2026-09-26  
**Status**: Accepted  

## Context

After 096 (cash／transfer push-only) and 101（instruments／positions dedicated GETs）, personal sync pull still dumped invest-kind transactions (`buy`／`sell`／`dividend`／`fee`／`realized`). That residual blocked treating dedicated reads as sole invest-history truth and left cold-cache position detail dependent on sync merge.

## Decision

1. **Omit all personal `transactions` from sync pull** — Leave `data.transactions: []`. Keep the all-kinds `transactions` invalidate probe so cash list and position history GETs refresh after writes.
2. **Extend `GET /api/transactions` with `position_id`** — When set: filter by position, include soft-delete tombstones, return `position_id`／`quantity`／`is_deleted`. Default cash-list behavior（`exclude_buy_sell` default true, active-only）unchanged when absent.
3. **`useMergedPositionTransactions`** — TanStack Query under `queryKeys.personal.transactions.list({ positionId })` + `mergeLwwRows` LWW overlay; `PositionDetailDialog` uses merged txs for `listPositionTradeDetails`／edit lookups.
4. **mergeServer** — Empty pull does not wipe local cash／optimistic invest rows; templates remain the only personal residual pull query.
5. **Out of scope** — `ledgerCategoryTemplates` slim, `portfolio_dirty`, watermark, Expo remap.

## Consequences

- **Positive**: Cold-cache position trade history works via dedicated GET; sync payloads shrink; invalidate vocabulary unchanged.
- **Negative**: Positions with >100 trades need pagination follow-up; LocalStorage may retain stale invest rows until overwritten by overlay／writes（UI must not treat store as sole remote truth）.
- **Follow-ups**: Optional templates slim／`portfolio_dirty`／watermark（see [docs/react-query-read-model.md](../react-query-read-model.md)）.
