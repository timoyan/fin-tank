# 073 Slim transaction list panel

Living spec for AI context. ADR: [docs/adr/073-slim-transaction-list-panel.md](../docs/adr/073-slim-transaction-list-panel.md)

## Overview & Requirements

Move transaction-list store/filter/form orchestration into one workspace hook; keep presentational children.

| ID | Requirement |
|----|-------------|
| FR-001 | One workspace hook; root has no finance store |
| FR-002 | Keep Filters/Rows/Actions/helpers |
| FR-003 | Behavior freeze |
| FR-004–005 | Do not edit add-transaction / MonthReportDrawer / finance write semantics; FSD |
| FR-006 | Export frozen |
| FR-007–009 | Minimal hook tests; one merge; docs (mark 072 done) |

**Out of scope**: API-backed list rewrite (090); infinite scroll.

## Data Model

No schema changes (pre-090 local-list era for this slice).

## Contracts

`workspace-hook`, call-site inventory.

## Architecture

`widgets/transaction-list`. See ADR.
