# ADR 028: Scrollable report tables

**Date**: 2026-09-27
**Status**: Accepted

## Context
Long category/invest tables forced the whole month-report page to scroll, losing month headers and footer totals.

## Decision
1. Table wrappers: `overflow-y: auto` + flex-grow (`minHeight: 0`) to fill remaining viewport.
2. Sticky `thead` (`top: 0`) and `tfoot` (`bottom: 0`); keep sticky first column.
3. Remove the「投資統計」title above the invest table.

## Consequences
- **Positive**: Headers/footers stay visible while scanning long bodies.
- **Negative**: Relies on browser sticky+overflow behavior; first-column corners need careful z-index/background.
