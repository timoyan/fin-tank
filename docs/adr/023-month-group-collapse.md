# ADR 023: Month group collapse

**Date**: 2026-09-27
**Status**: Accepted

## Context
Month-report ledger showed every category subgroup plus separate `*合計` rows, making the default view very tall.

## Decision
1. Move group totals onto **visible group header month cells** via `groupMonthTotal` (prefer `isSummary.formula`, else signed Σ of non-summary children).
2. Stop rendering `isSummary` rows in the UI table; CSV export may still include them.
3. `LedgerPanel` holds session `expandedGroupKeys` (key=`groupName`); default empty; clear on `reportYear` change / unmount.
4. Whole visible group row toggles expand; toolbar one「全部展開／全部收合」beside title.
5. Read-only report semantics unchanged; no finance-store persistence of expand state.

## Consequences
- **Positive**: Shorter default scan; totals still accurate vs formula.
- **Negative**: Do not verify totals by summing displayed expense abs values; CSV still has summary rows.
