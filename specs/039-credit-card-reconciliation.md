# 039 Credit card reconciliation

Living spec for AI context. ADR: [docs/adr/039-credit-card-reconciliation.md](../docs/adr/039-credit-card-reconciliation.md)

## Overview & Requirements

Per-bank credit-card reconciliation dialog: filtered card spends, oldest first, fullscreen.

| ID | Requirement |
|----|-------------|
| FR-001 | Trigger only if bank has credit cards |
| FR-002–005 | Fullscreen dialog; bank card txs only; date asc; closable |

## Data Model

No new entities. Uses Bank + credit_card FundingLocations + transactions.

## Contracts

None (client filter). Feature contracts README notes UI-only.

## Architecture

- Feature `credit-card-reconciliation`; `TankSummary` callback → Personal layout dialog
- See ADR
