# ADR 076: Force local resync

**Date**: 2026-09-27
**Status**: Accepted

## Context

Users needed a managed way to wipe **local** finance cache and full-pull from the cloud after corruption or stuck state, without conflating that with the header’s everyday incremental sync.

## Decision

1. **Settings entry only** (desktop + mobile settings): confirm with “unsynced local changes will be lost” warning.
2. **Flow**: clear current-account local finance → `scope=all` + `pullSince=0` full pull; keep session; never mutate remote as part of this op.
3. **10-minute cooldown** after **success**, persisted across reload for same device/account; failures do not start cooldown; offline refuses (no clear-without-pull); busy UI blocks double-fire.

## Consequences

- **Positive**: Recoverable local state without logout or remote wipe.
- **Negative**: Destructive to pending unsynced local edits; cooldown must be obvious in UI.
