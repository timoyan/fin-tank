# ADR 111: Shrink WS-healthy shared poll／enter-share sync

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

After 109／110, co-edit and personal multi-device freshness use WS → direct invalidate. Timed shared poll and repeat `/share` enter／focus ledgers sync still ran while the push channel was healthy, duplicating traffic WS already covers.

## Decision

1. **Poll** — `shouldPoll` returns false when `isLedgerPushWsConnected()`, even if multi-member shared books would otherwise need poll.
2. **`/share` heal** — Keep once-per-login ledgers heal (`pullSince: 0`) regardless of WS health (cursor-poison／missed capital risk).
3. **Quieter `/share`** — When WS connected and heal done: skip re-entry incremental enter-sync; when WS connected: skip `/share` focus ledgers sync.
4. **Fallback** — When WS down, restore prior poll／focus／re-entry ledgers sync.
5. **Unchanged** — Dirty direct invalidate (109／110); personal focus／boot／online sync; write-triggered／boot `all` sync.
6. **Out of scope** — Drop heal entirely; heal-only GET sync; empty `data.*`; watermark.

## Consequences

- **Positive**: Less redundant ledgers sync when WS covers co-edit; heal retained for known cursor risk.
- **Negative**: Reconnect mid-session still relies on dirty／heal flag rules; solo／closed books unchanged.
- **Follow-ups**: GET sync heal-only; strip empty `data.*`; optional watermark — see [docs/react-query-read-model.md](../react-query-read-model.md).
