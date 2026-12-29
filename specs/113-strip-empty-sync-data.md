# 113 Strip empty sync pull `data.*`

Living spec for AI context. ADR: [docs/adr/113-strip-empty-sync-data.md](../docs/adr/113-strip-empty-sync-data.md)

## Overview & Requirements

Sync GET omits empty-array entity keys under `data` (all-empty → `data: {}`). Client merges sparse／missing `data` without failing and still applies `invalidate`. Watermark and cadence changes out of scope.

| ID | Requirement |
|----|-------------|
| FR-001 | Omit empty-array `data` keys |
| FR-002 | All-empty → `{}` (or omit `data`) |
| FR-003 | Keep `timestamp`／`invalidate`／pagination |
| FR-004 | Client tolerates missing `data`／keys |
| FR-005 | Non-empty keys still LWW-merge |
| FR-006 | Out of scope: watermark, 112 cadence, dirty contract |

**Success**: Server sparse `data`（SC-001）; client invalidate without entity keys（SC-002）; non-empty merge（SC-003）; 112／dirty green（SC-004）.

## Data Model

No D1 change. Wire: `data?: Record<string, unknown[]>` with only non-empty arrays.

## API Contracts

```ts
{
  timestamp: number
  has_more: boolean
  next_cursor?: string
  invalidate: SyncInvalidateDomain[]
  data?: Record<string, unknown[]>  // no empty-array keys; may be {}
}
```

POST sync unchanged.

## Architecture & ADR Link

- Server: `apps/web/functions/api/sync.ts`
- Client: `apps/web/src/shared/sync/runClientSync.ts`
- Docs: `docs/react-query-read-model.md`／patterns／roadmap

Full decision record: [docs/adr/113-strip-empty-sync-data.md](../docs/adr/113-strip-empty-sync-data.md).
