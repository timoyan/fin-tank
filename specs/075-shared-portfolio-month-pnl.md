# 075 Shared portfolio month PnL total

Living spec for AI context. ADR: [docs/adr/075-shared-portfolio-month-pnl.md](../docs/adr/075-shared-portfolio-month-pnl.md)

## Overview & Requirements

Show per-month book-wide PnL sum beside the month label on shared capital month-stats (desktop + mobile).

| ID | Requirement |
|----|-------------|
| FR-001 | Desktop column 「月盈虧合計」 |
| FR-002 | Sum of existing member month PnL (no formula rewrite) |
| FR-003 | Mobile title-row same label/value |
| FR-004 | Keep per-member columns/cards |
| FR-005–006 | No other share/personal invest surfaces |
| FR-007 | One merge |
| FR-008 | No cross-month footer total |

**Out of scope**: changing capital event writes; personal invest month stats.

## Data Model

No schema changes; display-only aggregate.

## Contracts

`month-pnl-total-column`.

## Architecture

Pure sum helper + `PortfolioCapitalMonthlyStats` (and mobile card header). See ADR.
