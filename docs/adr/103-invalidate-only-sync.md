# ADR 103: Invalidate-only sync pull (P4)

**Date**: 2026-09-25  
**Status**: Accepted  

## Context

After P0–P3 dedicated personal／shared GET reads, sync pull still shipped full entity arrays for those domains and the client invalidated blunt `["personal"]`／`["shared"]` roots on every non-first settle. That kept dual-path cost (D1 select＋bandwidth＋merge) and made cold start dependent on bulk pull for lists that already had stable APIs.

## Decision

1. **Pull omits covered entities** — P0–P3 API-covered keys always return `[]` on `GET /api/sync`. Residual merge remains for `ledgerCategoryTemplates` and invest-kind `transactions` (096). **105** also omits `ledgerMembers`／`ledgerParticipants`／`portfolioMembers`／`portfolioParticipants` (dedicated GETs＋RQ).
2. **`invalidate: SyncInvalidateDomain[]` on every pull** — Domains: `funding`｜`categories`｜`transactions`｜`stats`｜`instruments`｜`schedules`｜`loans`｜`billPayments`｜`ledgers`｜`portfolio`. `since === 0` emits the full set for the request scope; incremental pulls use EXISTS probes on covered tables (`#fn/syncInvalidate`／`#fn/syncInvalidateProbes`). The `transactions` probe matches **any** personal transaction kind (cash／transfer／invest) so GET `/api/transactions` list invalidates after cash writes; residual sync merge of invest kinds is unchanged (096).
3. **Client settle mapping** — `runClientSync` returns `invalidate: Domain[] | undefined` (`undefined` if the field was absent on the response). `useClientSyncRhythm`: first settle opens the reads gate only; later settles with a non-empty list call `applySyncInvalidate` → finest `queryKeys` prefixes; **present empty `[]` is quiet** (no scope-root wipe); **absent field** falls back to today’s personal／shared roots (legacy).
4. **Shared poll** — `needsSharedLedgerPoll`／`needsSharedPortfolioPoll` count multi-member residual membership and skip only containers marked closed／deleted in the store, so optimistic solo rows cannot disable shared poll.
5. **Push unchanged** — POST `/api/sync` LWW／dirty／funding balance snap unchanged; WS `ledger_dirty` still → `triggerSync("ledgers")` and inherits the same invalidate vocabulary.

## Consequences

- **Positive**: Typical incremental pull no longer ships catalog／domain／shared list bodies; reads refresh via GETs; quiet polls do not storm RQ; cold start bootstraps via the existing reads gate＋queries.
- **Negative**: Residual merge／poll still depend on members／templates／invest txs until later features; no watermark／version map yet; no `portfolio_dirty`.
- **Follow-ups**: Optional members／participants GETs; invest slim; `portfolio_dirty`; pull watermark.
