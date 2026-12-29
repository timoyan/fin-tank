# ADR 113: Strip empty sync pull `data.*`

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

After P4–107, sync GET still serialized a full `data` map of empty entity arrays. Clients only needed `invalidate`＋metadata for most pulls.

## Decision

1. **Server** — Before responding, drop `data` keys whose values are empty arrays; when all empty, send `data: {}`.
2. **Client** — Treat missing／empty `data` as no rows to merge; still honor `invalidate`, `timestamp`, `has_more`, `next_cursor`.
3. **Non-empty keys** — Remain and merge via existing LWW.
4. **Out of scope** — Watermark／version map; cadence (112); invalidate semantics; GET removal.

## Consequences

- **Positive**: Smaller pull payloads; clearer “invalidate-only” wire shape.
- **Negative**: Older assumptions that every entity key exists as `[]` break — this SPA already uses `|| []`／undefined checks.
- **Follow-ups**: Optional watermark — done as [114](./114-sync-watermark.md); see [docs/react-query-read-model.md](../react-query-read-model.md).
