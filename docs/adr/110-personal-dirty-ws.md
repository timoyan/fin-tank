# ADR 110: Personal dirty WS (multi-device)

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

After 109, shared co-edit refreshes via WS → direct invalidate. Personal multi-device still relied on focus／boot／online sync pull for the other device to learn about remote personal writes.

## Decision

1. **Wire** — `{ type: "personal_dirty", domains: string[], at }` on the existing UserPresence channel.
2. **Server** — After successful sync push with `processedCount > 0`, map outbound entities → personal domains (`personalDomainsFromOutboundChanges`) and `notifyPersonalDirty` to the **writing user only** (best-effort `waitUntil`).
3. **DO** — `/notify` accepts `ledger_dirty`｜`portfolio_dirty`｜`personal_dirty` (was ledger-only; portfolio／personal fan-out was incorrectly rejected).
4. **Client** — Debounce ~300ms with shared dirty buffer; `applySyncInvalidate`; no notify-only sync pull.
5. **Fallbacks** — focus／boot／online personal（or all）sync unchanged.
6. **Out of scope** — Drop focus sync when WS healthy, shared poll changes, empty `data.*`, watermark.

## Consequences

- **Positive**: Other devices／tabs of the same user refresh personal reads without a notify pull; domain vocabulary matches settle invalidate.
- **Negative**: Self-echo may double-invalidate (harmless); domain-level not per-id.
- **Follow-ups**: Shrink poll／enter-`/share` sync when WS healthy; heal-only GET sync — see [docs/react-query-read-model.md](../react-query-read-model.md).
