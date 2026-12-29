# 036 Month report fullscreen 3 columns

Living spec for AI context. ADR: [docs/adr/036-month-report-fullscreen-3cols.md](../docs/adr/036-month-report-fullscreen-3cols.md)

## Overview & Requirements

Fullscreen month-report dialog; ledger / invest / bill tables in responsive multi-column layout with independent scroll.

| ID | Requirement |
|----|-------------|
| FR-001 | Dialog fullscreen (inset 0, radius 0) |
| FR-002 | Three-column wrapper + per-table internal scroll |
| FR-003 | auto-fit columns stretch when fewer tables |

## Data Model

None.

## Contracts

None.

## Architecture

- `LedgerPanel` dialog styles + multi-column content grid
- See ADR
