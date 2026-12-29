# ADR 034: Month report UI align

**Date**: 2026-09-27
**Status**: Accepted

## Context
Ledger, invest, and bill-payment tables in month report drifted in first-column width and footer styling, so month columns no longer lined up.

## Decision
1. Wrap all three tables in shared `MonthReportTableLayout`.
2. Fix first column width `MONTH_REPORT_FIRST_COL_WIDTH = 240px`.
3. Share `MONTH_REPORT_FOOTER_ROW_STYLE` / `MONTH_REPORT_FOOTER_FIRST_COL_STYLE` for footer consistency; document in ui-kit.

## Consequences
- **Positive**: Vertical month-column alignment across tables.
- **Negative**: Fixed 240px first column may truncate long labels (ellipsis/tooltip elsewhere).
