# 118 Sync rhythm pure helpers

Living spec for AI context. ADR: [docs/adr/118-sync-rhythm-extract.md](../docs/adr/118-sync-rhythm-extract.md)

## Overview & Requirements

Move pure sync-rhythm helpers out of `useClientSyncRhythm` without changing watermark／WS dirty→invalidate／skipPull／boot／`/share` heal semantics.

| ID | Requirement |
|----|-------------|
| FR-001 | Pure module for scope／skipPull／pending coalesce／poll snapshot helpers |
| FR-002 | No sync semantic change |
| FR-003 | Hook return `{ isOnline, wsLive, syncStatus, triggerSync }` frozen; App import path OK |
| FR-004 | Existing rhythm tests stay green |
| FR-005 | No `processes/`／`runClientSync` rewrite／D1／WS protocol change |
| FR-006 | Update codebase-health #5 |

**Success**: Tests green（SC-001）; hook thinner（SC-002）; health accurate（SC-003）.

**Out of scope**: Sharing converge; tx-list; invalidate domain set changes.

## Data Model

No D1 change. `SyncMutationInput` = `SyncScope` or `{ scope?, pullSince?, skipPull? }`.

## API Contracts

Pure (`@/app/clientSyncRhythmHelpers`): `resolveSyncScope`, `resolveSkipPull`, `buildSyncMutationInput`, `mergePendingSyncInput`, `sharedPollInputs`, `hasFinanceQuerySuccessCache`.

Hook (`useClientSyncRhythm`): frozen return; may re-export helpers.

## Architecture & ADR Link

```text
apps/web/src/app/
├── clientSyncRhythmHelpers.ts
├── clientSyncRhythmHelpers.test.ts
├── useClientSyncRhythm.ts          # orchestration + re-exports
└── useClientSyncRhythm.test.tsx
```

Full decision record: [docs/adr/118-sync-rhythm-extract.md](../docs/adr/118-sync-rhythm-extract.md).
