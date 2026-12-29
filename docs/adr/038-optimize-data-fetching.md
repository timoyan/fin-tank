# ADR 038: Optimize data fetching (sync pagination)

**Date**: 2026-09-27
**Status**: Accepted

## Context
Full `GET /api/sync` payloads for large histories caused Worker timeout/OOM and client freezes.

## Decision
1. Backend per-table sequential cursor `<tableName>:<lastId>` with row cap (~1000); response includes `has_more` + `next_cursor`.
2. Client `runClientSync` loops while `has_more`; persist `sync_cursor` in Zustand/localStorage until complete for resume after failure.
3. Soft-deleted rows return slim `{id, is_deleted:1}` payloads.
4. No Sync Horizon in this feature — still pull full history via pages for correct local balances/stats.

## Consequences
- **Positive**: Large accounts sync without Worker OOM; resumable pulls; smaller delete payloads.
- **Negative**: Many sequential round-trips for huge histories; cursor state must stay consistent across tables.
