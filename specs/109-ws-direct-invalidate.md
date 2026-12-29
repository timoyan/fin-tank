# 109 WS direct invalidate

Living spec for AI context. ADR: [docs/adr/109-ws-direct-invalidate.md](../docs/adr/109-ws-direct-invalidate.md)

## Overview & Requirements

Shared `ledger_dirty`／`portfolio_dirty` on a healthy push connection debounce then directly invalidate `ledgers`／`portfolio` read caches — **no** notify-only sync pull. Disconnect poll／focus／`/share` heal keep ledgers sync. Sync push write path unchanged. Wire format unchanged from 108.

| ID | Requirement |
|----|-------------|
| FR-001 | Healthy push + ledger dirty → invalidate `ledgers` without notify-only sync pull |
| FR-002 | Healthy push + portfolio dirty → invalidate `portfolio` without notify-only sync pull |
| FR-003 | Debounce (~300ms) coalesces bursts into one invalidate wave |
| FR-004 | Push unhealthy → retain poll／focus ledgers-scope sync fallback |
| FR-005 | Local write → sync push → settle refresh still works |
| FR-006 | Wire `ledger_dirty`／`portfolio_dirty` unchanged |
| FR-007 | Out of scope: personal dirty WS, drop poll, drop enter-`/share` sync, empty `data.*`, watermark |

**Success**: Dirty path zero notify-only pull + invalidate（SC-001／002）; disconnect fallback（SC-003）; write path regression（SC-004）.

## Data Model

No D1 schema. Client transient `SharedDirtyKinds` `{ ledger?, portfolio? }` → domains `ledgers`／`portfolio` → `applySyncInvalidate`.

## API Contracts

Inbound (unchanged):

```ts
{ type: "ledger_dirty"; ledgerIds: string[]; at: number }
{ type: "portfolio_dirty"; bookIds: string[]; at: number }
```

After debounce: map kinds → `applySyncInvalidate`; MUST NOT `GET /api/sync` solely for that flush.

## Architecture & ADR Link

- Mapper: `apps/web/src/shared/sync/dirtyInvalidate.ts`
- Rhythm: `apps/web/src/app/useClientSyncRhythm.ts` (dirty effect)
- Reuse: `applySyncInvalidate`／`queryKeys.shared.*`
- Tests: `useClientSyncRhythm.test.tsx`、`dirtyInvalidate.test.ts`

Full decision record: [docs/adr/109-ws-direct-invalidate.md](../docs/adr/109-ws-direct-invalidate.md).
