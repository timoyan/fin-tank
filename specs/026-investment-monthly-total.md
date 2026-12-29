# 026 Investment monthly total

Living spec for AI context. ADR: [docs/adr/026-investment-monthly-total.md](../docs/adr/026-investment-monthly-total.md)

## Overview & Requirements

Show per-month personal investment totals split by currency in month report (client projection).

| ID | Requirement |
|----|-------------|
| FR-001 | Sum investment amounts by month |
| FR-002 | Surface monthly investment total in month report |
| FR-003 | Split totals by currency (no forced single-currency conversion) |

## Data Model

No schema. Derive `{ [currency]: number }` from `Transaction[]` via `isPersonalInvestmentTransaction`.

## Contracts

None (UI projection).

## Architecture

- `widgets/month-report` aggregation + display (later footered into `InvestmentStatsTable` by 027)
- See ADR
