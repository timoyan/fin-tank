# 114 Optional sync pull watermark（versions）

Living spec for AI context. ADR: [docs/adr/114-sync-watermark.md](../docs/adr/114-sync-watermark.md)

## Overview & Requirements

Sync GET may return `versions` (domain → numeric high-water) with `invalidate`. Client MAY echo last-seen map to drop domains whose high-water has not advanced. Omit → legacy vs `since`. Heal (`since === 0`) still full-scope invalidate. Keep coarse `since`／`last_sync_time`／`sync_cursor`; 112／113 unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | Response `versions` covers invalidate domains; heal covers full scope |
| FR-002 | Request `versions` filters incremental invalidate (server HW > client) |
| FR-003 | Omit request `versions` → pre-feature invalidate vs `since` |
| FR-004 | Heal ignores client versions for invalidate membership |
| FR-005 | SPA persists／sends map; skipPull needs no versions GET |
| FR-006 | Keep `since`; no D1 migration; 112／113 stay |

**Success**: Response versions（SC-001）; echo drop／advance（SC-002）; omit legacy（SC-003）; SPA send／store＋skipPull（SC-004）.

## Data Model

No D1 change.

| Field | Where | Meaning |
|-------|--------|---------|
| `versions` | Sync GET response／optional request | `Partial<Record<SyncInvalidateDomain, number>>` |
| `sync_domain_versions` | SPA finance store (persisted) | Last-seen map |

## API Contracts

```ts
// GET /api/sync?since=&scope=&cursor=&versions=<url-encoded JSON>
{
  timestamp: number
  has_more: boolean
  next_cursor?: string
  invalidate: SyncInvalidateDomain[]
  versions: Partial<Record<SyncInvalidateDomain, number>>
  data?: Record<string, unknown[]>
}
```

- Omit request `versions` → invalidate as today (vs `since`).
- `since === 0` → full scope invalidate; ignore client versions for membership.
- Incremental + client versions → include iff server high-water > client (and dirty vs `since`).

## Architecture & ADR Link

- Server: `syncInvalidate.ts`／`syncInvalidateProbes.ts`／`sync.ts`
- Client: `runClientSync.ts`／finance `sync_domain_versions`
- Docs: `react-query-read-model.md`／`patterns.md`／roadmap／CHANGELOG

Full decision record: [docs/adr/114-sync-watermark.md](../docs/adr/114-sync-watermark.md).
