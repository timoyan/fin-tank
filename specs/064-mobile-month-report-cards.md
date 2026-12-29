# 064 Mobile month report cards

Living spec for AI context. ADR: [docs/adr/064-mobile-month-report-cards.md](../docs/adr/064-mobile-month-report-cards.md)

## Overview & Requirements

On narrow viewports, personal 「收支」 uses single-month cards instead of the 12-month matrix.

| ID | Requirement |
|----|-------------|
| FR-001 | `< 768px` → single-month card view |
| FR-002 | Month switcher (1–12 + prev/next) |
| FR-003 | Summary: income, expense, net, savings rate |
| FR-004 | Category cards + expense share bar |
| FR-005 | Expand/collapse for child categories |
| FR-006 | `≥ 768px` keep full year table |
| FR-007 | Design tokens / touch targets |

**Out of scope**: changing projection math; invest/bank cards (065).

## Data Model

No schema changes; same month projections as desktop.

## Contracts

UI only.

## Architecture

`MobileLedgerCards` beside existing `LedgerTable` / month-report widget. See ADR.
