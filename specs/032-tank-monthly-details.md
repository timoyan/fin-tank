# 032 Tank monthly details

Living spec for AI context. ADR: [docs/adr/032-tank-monthly-details.md](../docs/adr/032-tank-monthly-details.md)

## Overview & Requirements

Click tank card → dialog of current-month txs (ledger + invest) for that tank.

| ID | Requirement |
|----|-------------|
| FR-001–002 | Clickable tanks open monthly details dialog |
| FR-003–006 | Current month ledger+invest unified list newest-first; date/label/amount in/out clear |
| FR-007 | Closable (X / Esc / overlay) |

## Data Model

No new entities. Filter existing `Transaction` by funding id + month.

## Contracts

None.

## Architecture

- Feature `tank-monthly-details`; wired from `entities/tank` / personal layout
- See ADR
