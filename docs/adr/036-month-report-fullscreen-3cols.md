# ADR 036: Month report fullscreen 3 columns

**Date**: 2026-09-27
**Status**: Accepted

## Context
Month report dialog was inset with rounded chrome and stacked tables; users wanted fullscreen and side-by-side ledger / invest / bill panels.

## Decision
1. `LedgerPanel` dialog: `inset: 0`, `borderRadius: 0` (fullscreen).
2. Grid/flex wrapper for the three tables as columns with independent internal scroll (`overflow: hidden` container, `auto` on table layouts).
3. `repeat(auto-fit, minmax(400px, 1fr))` (or equivalent) so one/two visible tables still expand.

## Consequences
- **Positive**: Dense comparison across three report surfaces; uses full viewport.
- **Negative**: Narrow viewports wrap columns; needs minmax to avoid crushed tables.
