# 034 Month report UI align

Living spec for AI context. ADR: [docs/adr/034-month-report-ui-align.md](../docs/adr/034-month-report-ui-align.md)

## Overview & Requirements

Shared layout + footer tokens so ledger / invest / bill tables align month columns.

| ID | Requirement |
|----|-------------|
| FR-001 | All three tables use `MonthReportTableLayout` |
| FR-002 | First col fixed 240px |
| FR-003 | Shared footer row/first-col styles |

## Data Model

None.

## Contracts

None (UI kit constants).

## Architecture

- Shared month-report table layout + styles; ui-kit note
- See ADR
