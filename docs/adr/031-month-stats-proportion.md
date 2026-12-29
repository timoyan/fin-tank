# ADR 031: Month stats proportion

**Date**: 2026-09-27
**Status**: Accepted

## Context
Month ledger showed absolute TWD only; users wanted category share of monthly income/expense.

## Decision
1. Compute month income/expense totals in `LedgerTable` via existing `groupMonthTotal` on「收入」/「支出」groups.
2. UI mode toggle: `amount` | `percentage` | `both`; persist in `localStorage` (`monthReportDisplayMode`, default amount).
3. Division by zero → fallback「—」; no network / schema change.

## Consequences
- **Positive**: Instant proportion analysis without new APIs.
- **Negative**: Depends on group naming「收入」「支出」; both mode denser on mobile.
