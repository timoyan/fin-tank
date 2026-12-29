# 110 Personal dirty WS

Living spec for AI context. ADR: [docs/adr/110-personal-dirty-ws.md](../docs/adr/110-personal-dirty-ws.md)

## Overview & Requirements

Same-account multi-device: after personal sync push, best-effort `personal_dirty` (personal read domains) on UserPresence. Receiver debounces then direct invalidate — **no** notify-only sync pull. Shared 109 paths unchanged; focus／boot／online personal sync retained.

| ID | Requirement |
|----|-------------|
| FR-001 | Successful personal upload → notify same user with affected personal domains |
| FR-002 | Client personal dirty → invalidate listed domains without notify-only sync pull |
| FR-003 | Debounce coalesces domain unions |
| FR-004 | Notify best-effort; must not fail sync HTTP |
| FR-005 | Sync push remains for entity upload |
| FR-006 | Shared dirty (109) unchanged |
| FR-007 | Out of scope: remove focus／boot sync, poll shrink, `data.*`, watermark |

**Success**: Client no notify pull（SC-001／002）; server notify＋swallow errors（SC-003）; focus／boot regression（SC-004）.

## Data Model

No D1 schema. Wire: `{ type: "personal_dirty", domains, at }`. Allowed domains: `funding`｜`categories`｜`transactions`｜`stats`｜`instruments`｜`schedules`｜`loans`｜`billPayments`.

## API Contracts

- Internal DO `POST /notify` with dirty JSON (ledger｜portfolio｜personal).
- Sync POST: after batch, if personal domains from outbound and `processedCount > 0` → `notifyPersonalDirty`.

## Architecture & ADR Link

- Protocol: `functions/lib/ledgerPushProtocol.ts`＋SPA mirror
- Notify: `functions/lib/personalNotify.ts`；map: `personalDomainsFromOutboundChanges`
- DO: `functions/durable-objects/UserPresence.ts`
- Client: `ledgerPushWs.ts`、`dirtyInvalidate.ts`、`useClientSyncRhythm.ts`

Full decision record: [docs/adr/110-personal-dirty-ws.md](../docs/adr/110-personal-dirty-ws.md).
