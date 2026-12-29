# 029 Portfolio capital tabs

Living spec for AI context. ADR: [docs/adr/029-portfolio-capital-tabs.md](../docs/adr/029-portfolio-capital-tabs.md)

## Overview & Requirements

Shared portfolio capital: Details + Monthly Stats tabs; book-level monthly aggregates.

| ID | Requirement |
|----|-------------|
| FR-001–003 | Tabbed capital section; Details = events; Monthly Stats tab |
| FR-004–006 | Aggregate by month; monthly PnL; ending equity + monthly net change |

## Data Model

Derived `PortfolioCapitalMonthRow`: month, opening, contribute, withdraw, pnl, equity/net change. No D1 change.

## Contracts

None (client projection).

## Architecture

- `PortfolioCapitalSection` tabs → ledger + `PortfolioCapitalMonthlyStats` + `getBookCapitalMonthViews`
- See ADR
