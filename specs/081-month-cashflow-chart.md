# 081 Month cashflow chart

Living spec for AI context. ADR: [docs/adr/081-month-cashflow-chart.md](../docs/adr/081-month-cashflow-chart.md)

## Overview & Requirements

Add a collapsible SVG cashflow dashboard (12-month bars + expense group share) atop month-report 「收支」.

| ID | Requirement |
|----|-------------|
| FR-001 | Dashboard above ledger tab |
| FR-002 | 12-month income vs expense bars for `reportYear` |
| FR-003 | Group expense proportion bar |
| FR-004 | Collapse/expand (default open) |
| FR-005 | Pure SVG/CSS — no chart libs |
| FR-006 | `--ft-*` colors only |

**Out of scope**: invest/bank charts; interactive drill-down library.

## Data Model

No schema changes; uses existing year/month projections.

## Contracts

UI component props only.

## Architecture

`MonthCashflowDashboard` in month-report feature/widget. See ADR.
