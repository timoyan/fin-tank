# ADR 073: Slim transaction list panel

**Date**: 2026-09-27
**Status**: Accepted

## Context

`TransactionListPanel` (~534 lines) still owned store, filters, expense/transfer form state, and save/edit/delete/quick-add orchestration despite existing Filters/Rows/Actions helpers.

## Decision

1. **Exactly one** `useTransactionListWorkspace` for store, filters, forms, `listedTxs`, and mutation orchestration — root has **zero** `useFinanceStore`.
2. **Keep** existing Filters/Rows/Actions/helpers; root keeps JSX assembly, `useUiDrawer`, body overflow, lazy drawers.
3. **Freeze** export; minimal hook tests (filters, save fail/success, quick-add branch); one merge.

## Consequences

- **Positive**: Panel is pure assembly; list logic testable without full RTL.
- **Negative**: Transfer edge cases not all forced into hook tests (by design).
