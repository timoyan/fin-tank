# ADR 109: WS dirty → direct invalidate

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

After P4 invalidate-only sync and 108 `portfolio_dirty`, shared co-edit still did: dirty WS → debounce → `triggerSync("ledgers")` → GET sync pull → `invalidate[]` → refetch. The pull hop existed only to learn which read domains to refresh, even though `ledger_dirty`／`portfolio_dirty` already imply `ledgers`／`portfolio`.

## Decision

1. **Direct invalidate** — On `onLedgerDirty`／`onPortfolioDirty`, buffer dirty kinds, ~300ms debounce, then `applySyncInvalidate(queryClient, domains)` via `domainsFromSharedDirtyKinds`.
2. **No notify-only pull** — That flush MUST NOT call `triggerSync("ledgers")`／`runClientSync`.
3. **Wire unchanged** — Keep 108 message shapes; ids unused for per-query targeting this phase.
4. **Fallback retained** — Disconnect poll、`/share` focus、and `/share` heal still use ledgers-scope sync.
5. **Write path unchanged** — Local writes still sync push → settle invalidate.
6. **Constitution V** — Prefer direct invalidate when push healthy; sync pull = heal／disconnect／focus.
7. **Out of scope** — Personal dirty WS, drop shared poll when WS healthy, remove `/share` enter sync, empty `data.*` shell, watermark.

## Consequences

- **Positive**: Fewer sync pulls on co-edit; shared reads refresh via existing RQ domain map; aligns with on-demand GET + push-driven refetch.
- **Negative**: Domain-level invalidate (not per-id); still relies on poll when WS down.
- **Supersedes**: Client path in [ADR 108](./108-portfolio-dirty.md) Decision §4 (`triggerSync("ledgers")` on dirty).
- **Follow-ups**: Personal dirty WS; stretch／drop poll when WS healthy; heal-only GET sync — see [docs/react-query-read-model.md](../react-query-read-model.md).
