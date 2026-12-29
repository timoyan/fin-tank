# 074 Desktop month summary

Living spec for AI context. ADR: [docs/adr/074-desktop-month-summary.md](../docs/adr/074-desktop-month-summary.md)

## Overview & Requirements

Align wide-screen ledger table footer with mobile month-summary metrics via shared pure functions.

| ID | Requirement |
|----|-------------|
| FR-001 | Four footer rows with mobile-identical labels/order |
| FR-002 | Same calc rules; 「-」 when savings undefined on desktop |
| FR-003 | Labeled rows (not single opaque 合計) |
| FR-004 | Mobile cards unchanged |
| FR-005 | Body grouping/rules unchanged |
| FR-006 | Invest/bank/shared footers unchanged |
| FR-007 | One merge |

**Out of scope**: redesigning mobile cards; chart dashboard (081).

## Data Model

No schema changes.

## Contracts

`ledger-table-footer` summary row contract.

## Architecture

Shared pure summary helpers + `LedgerTable` footer. See ADR.
