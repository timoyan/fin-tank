# ADR 035: Codebase optimizations (route lazy)

**Date**: 2026-09-27
**Status**: Accepted

## Context
Initial SPA bundle still pulled major route pages and `BankStatementParseDrawer` (pdfjs) into the entry chunk.

## Decision
1. `React.lazy()` for `DashboardPage`, `LoginPage`, `PersonalPage`, `SchedulePage`, `SharePage` in `App.tsx` with `<Suspense fallback={null}>` around routes.
2. Lazy-load `BankStatementParseDrawer` inside `TransactionListPanel` under Suspense so pdfjs becomes its own chunk.

## Consequences
- **Positive**: Smaller first paint; pdfjs deferred until statement import.
- **Negative**: Brief suspense gaps on first navigation / first open of parse drawer.
