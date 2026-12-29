# 031 Month stats proportion

Living spec for AI context. ADR: [docs/adr/031-month-stats-proportion.md](../docs/adr/031-month-stats-proportion.md)

## Overview & Requirements

Category×month cells can show amount, % of month income/expense, or both; preference persisted locally.

| ID | Requirement |
|----|-------------|
| FR-001–002 | % of monthly income / expense totals |
| FR-003 | Toggle amount | percentage | both |
| FR-004 | Zero-total → fallback dash |
| FR-005 | Persist mode in localStorage |

## Data Model

UI pref only: `monthReportDisplayMode`. No D1/store schema change.

## Contracts

None.

## Architecture

- `LedgerTable` + toolbar mode control; totals via `groupMonthTotal`
- See ADR
