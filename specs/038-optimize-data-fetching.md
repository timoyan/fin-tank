# 038 Optimize data fetching

Living spec for AI context. ADR: [docs/adr/038-optimize-data-fetching.md](../docs/adr/038-optimize-data-fetching.md)

## Overview & Requirements

Paginated `/api/sync` with client loop + persisted cursor resume; slim soft-deletes; no sync horizon yet.

| ID | Requirement |
|----|-------------|
| FR-001 | Sync API chunking + next_cursor / has_more |
| FR-002–002b | Client auto-continue; persist cursor for resume |
| FR-003–005 | Per-table row caps; no horizon; slim soft-delete rows |

## Data Model

Client `sync_cursor?: string | null` on finance state. No D1 schema change.

## Contracts

`GET /api/sync?since=&cursor=` → chunk + `has_more` + `next_cursor`.

## Architecture

- Pages Function sync handler + `runClientSync` loop
- See ADR
