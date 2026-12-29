# ADR 030: Share portfolio month stats by account

**Date**: 2026-09-27
**Status**: Accepted

## Context
029 monthly stats showed book-wide columns only; multi-party books needed per capital account PnL / net CW / equity.

## Decision
1. Add `getBookCapitalMonthViewsByParty()` (keep old book-level helper); keys via existing `capitalPartyKey`.
2. Replace book columns with N×「{name} 月盈虧」+ N×「{name} 增減資」+ N×「{name} 期末淨值」; order parties by earliest event; column groups not interleaved.
3. Empty month/party →「-」; equity「-」before first event month.
4. Horizontal scroll + ellipsis titles for narrow screens; read-only cells.

## Consequences
- **Positive**: Per-party monthly capital view without new entities/API.
- **Negative**: Wide tables for many parties; labels fall back to id suffix when name missing.
