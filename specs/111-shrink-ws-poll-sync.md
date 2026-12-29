# 111 Shrink WS-healthy poll／share sync

Living spec for AI context. ADR: [docs/adr/111-shrink-ws-poll-sync.md](../docs/adr/111-shrink-ws-poll-sync.md)

## Overview & Requirements

When the user-level push channel is healthy: disable timed shared ledgers poll; skip `/share` focus and post-heal re-entry ledgers sync. Keep once-per-login `/share` heal (`pullSince: 0`). When push is down, restore prior poll／focus／re-entry. Dirty invalidate (109／110) and personal focus／boot／online sync unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | WS healthy → MUST NOT start timed shared poll sync |
| FR-002 | WS down → retain timed poll under prior need conditions |
| FR-003 | `/share` once-per-login heal (`pullSince: 0`) regardless of WS |
| FR-004 | WS healthy + heal done → MUST NOT re-entry incremental enter sync |
| FR-005 | WS healthy + focus on `/share` → MUST NOT ledgers sync for focus alone |
| FR-006 | WS down → `/share` focus／post-heal re-entry retain prior behavior |
| FR-007 | Out of scope: drop heal, heal-only GET, empty `data.*`, watermark |

**Success**: Poll／focus／re-entry gated when connected（SC-001／003）; disconnected regression（SC-002／004）; dirty／personal coverage green（SC-005）.

## Data Model

No D1 schema. Client: `shareHealDoneRef`／`shareVisitSyncedRef`; push health = WS `OPEN` via `isLedgerPushWsConnected`.

## API Contracts

No wire／API change. Client gates only:

| Gate | WS healthy | WS down |
|------|------------|---------|
| Timed shared poll | MUST NOT sync | Need → ledgers sync |
| `/share` first enter this login | Heal `pullSince: 0` | Same |
| `/share` re-enter after heal | MUST NOT sync | Incremental ledgers |
| Focus on `/share` | MUST NOT ledgers sync | Ledgers sync |

## Architecture & ADR Link

- Rhythm: `apps/web/src/app/useClientSyncRhythm.ts`（+ tests）
- Health: `isLedgerPushWsConnected`（existing）
- Docs: `docs/react-query-read-model.md`／patterns／roadmap

Full decision record: [docs/adr/111-shrink-ws-poll-sync.md](../docs/adr/111-shrink-ws-poll-sync.md).
