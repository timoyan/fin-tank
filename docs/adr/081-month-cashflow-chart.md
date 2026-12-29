# ADR 081: Month cashflow chart

**Date**: 2026-09-27
**Status**: Accepted

## Context

Month-report 「收支」 needed a lightweight visual overview (12-month income vs expense + expense group mix) without pulling a chart library into the bundle.

## Decision

1. **`MonthCashflowDashboard`** above the ledger tab content: 12-month bar compare for `reportYear` + expense-group proportion bar.
2. **Collapsible** (default expanded).
3. **Pure SVG/CSS** only — no Recharts/Chart.js; colors from `--ft-*` only.

## Consequences

- **Positive**: Instant visual scan; negligible bundle cost.
- **Negative**: Custom SVG means less chart interactivity than a library (accepted).
