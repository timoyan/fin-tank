# ADR 108: Portfolio dirty WS push

**Date**: 2026-09-26  
**Status**: Accepted  

## Context

Ledger WS v1 already fan-outs `ledger_dirty` on the UserPresence channel, but shared portfolio book／capital／roster writes still relied on 20s `scope=ledgers` poll for co-edit freshness. `sharedPollIntervalMs` kept the fast interval whenever open multi-member books existed because `portfolio_dirty` was not shipped.

## Decision

1. **Same channel, new message** — `{ type: "portfolio_dirty", bookIds: string[], at: number }` beside `ledger_dirty` on `/api/ws`／UserPresence.
2. **Fan-out** — `notifyPortfolioBooksDirty` queries `portfolio_members` and POSTs `/notify` per online user (best-effort; never fails HTTP).
3. **Dirty sources** — Sync push marks `dirtyBookIds` on successful book／capital writes; invite accept, members PATCH／DELETE, and participant create／rename／delete also notify.
4. **Client** — Parse `portfolio_dirty` → same ~300ms debounce as ledger dirty (**109**: direct `applySyncInvalidate`; originally `triggerSync("ledgers")`).
5. **Poll stretch** — When WS is connected, stretch shared poll even if `needsPortfolioPoll` (push covers freshness); keep fast when WS is down.
6. **Out of scope** — Splitting `scope=portfolios`, watermark／version map, personal WS, replacing poll entirely.

## Consequences

- **Positive**: Portfolio co-edit refreshes near real-time; shared poll can stretch with healthy WS even when books need co-edit; mirrors ledger notify surfaces.
- **Negative**: Domain-level shared refresh (post-109 no longer needs ledgers pull for notify); duplicate dirty allowed (debounce).
- **Follow-ups**: Client notify path moved to [ADR 109](./109-ws-direct-invalidate.md); optional pull watermark／version map（see [docs/react-query-read-model.md](../react-query-read-model.md)）.
