# ADR 064: Mobile month report cards

**Date**: 2026-09-27
**Status**: Accepted

## Context

The personal month-report 「收支」 view was a wide 12-month matrix that forced horizontal scrolling and was hard to read under 768px.

## Decision

1. **Breakpoint split**: `< 768px` → `MobileLedgerCards` (single-month cards); `≥ 768px` keep `LedgerTable`.
2. **Card stack**: Month switcher + summary card (income / expense / net / savings rate) + expandable category cards with expense share bars.
3. **Tokens only**: Ocean Glass / `--ft-*`, no hardcoded colors; touch targets per constitution.

## Consequences

- **Positive**: Readable monthly cashflow on phones without a wide grid.
- **Negative**: Two presentation paths to keep numerically aligned (later tightened by 074 shared pure helpers).
