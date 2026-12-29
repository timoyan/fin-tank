# 027 Investment multi-currency totals

Living spec for AI context. ADR: [docs/adr/027-investment-multi-currency-totals.md](../docs/adr/027-investment-multi-currency-totals.md)

## Overview & Requirements

Move multi-currency investment month totals into `InvestmentStatsTable` footer; remove standalone panel.

| ID | Requirement |
|----|-------------|
| FR-001 | Net invest total per currency per month (`isPersonalInvestmentTransaction`) |
| FR-002–003 | Show in table 合計 / multi footer rows |
| FR-004 | No separate「該月投資總計（按幣別）」panel |

## Data Model

`TotalsByCurrency = Record<string, Record<string, number>>` (currency → monthKey → amount).

## Contracts

None.

## Architecture

- Prop into `InvestmentStatsTable` tfoot; delete panel in `LedgerPanel`
- See ADR
