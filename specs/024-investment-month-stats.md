# 024 Investment month stats

Living spec for AI context. ADR: [docs/adr/024-investment-month-stats.md](../docs/adr/024-investment-month-stats.md)

## Overview & Requirements

Read-only personal investment buy-spend grid under month ledger; same report year months; CSV not extended.

| ID | Requirement |
|----|-------------|
| FR-001–003 | Block under ledger; instrument×month; buy abs(TWD) only |
| FR-004–004a | Personal instruments only; skip soft-deleted positions |
| FR-005–010 | Year sync; empty state; read-only; CSV unchanged; clear title; non-buy kinds excluded |

## Data Model

Projection `InstrumentMonthBuySpend`: instrumentId, label, monthSpend map. Sources: transactions/positions/instruments/rates.

## Contracts

UI-only projection; no new API.

## Architecture

- **Lib**: month-report personal invest month stats builder
- **UI**: `InvestmentStatsTable` under `LedgerTable` in `LedgerPanel`
- See ADR
