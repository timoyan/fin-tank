# 112 Heal-only GET sync

Living spec for AI context. ADR: [docs/adr/112-heal-only-get-sync.md](../docs/adr/112-heal-only-get-sync.md)

## Overview & Requirements

When push is healthy: write-triggered sync skips GET (`skipPull`) and only POSTs outbound; personal focus starts no sync. Boot, go-online, `/share` heal (`pullSince: 0`), force resync, and all syncs while push is down still GET. Dirty invalidate (109／110) and WS-healthy poll／`/share` gates (111) unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | WS healthy write sync → no GET; POST if outbound |
| FR-002 | WS healthy personal focus → no sync |
| FR-003 | Boot／go-online → still GET `all` |
| FR-004 | `/share` once-per-login heal → GET `pullSince: 0` |
| FR-005 | WS down poll／focus／re-entry／personal focus → retain GET |
| FR-006 | Force resync → retain GET pull-only |
| FR-007 | Push-only settle opens reads gate; outbound invalidate after push |
| FR-008 | Out of scope: empty `data.*`, watermark; keep 109–111 |

**Success**: skipPull／skip focus when connected（SC-001／002）; heal／disconnect GET（SC-003）; settle／outbound invalidate（SC-004）; 109–111 green（SC-005）.

## Data Model

No D1 schema. Client: `skipPull` on `runClientSync`; push health = `isLedgerPushWsConnected()`.

## API Contracts

Server GET／POST `/api/sync` unchanged. Client gates:

| Trigger | WS healthy | WS down |
|---------|------------|---------|
| Write debounce `all` | skipPull → POST if outbound | GET + POST |
| Personal focus (non-`/share`) | no sync | GET personal |
| Boot／go-online `all` | GET | GET |
| `/share` heal `pullSince: 0` | GET heal | GET heal |
| Shared poll／`/share` focus／re-entry | (111 skip) | GET ledgers |
| Force resync | GET pull-only | GET pull-only |

## Architecture & ADR Link

- Runner: `apps/web/src/shared/sync/runClientSync.ts`（`skipPull`）
- Rhythm: `apps/web/src/app/useClientSyncRhythm.ts`
- Docs: `docs/react-query-read-model.md`／patterns／roadmap

Full decision record: [docs/adr/112-heal-only-get-sync.md](../docs/adr/112-heal-only-get-sync.md).
