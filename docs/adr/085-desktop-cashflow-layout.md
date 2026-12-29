# ADR 085: Desktop cashflow dashboard two-column layout

**Date**: 2026-09-16
**Status**: Accepted

## Context
081 already puts a yearly cashflow board on month-stats 「收支」: four yearly figures, 12-month bars, expense-structure share, collapse. The desktop board was a single vertical stack. The person asked for two columns on wide screens: bars left; yearly figures top-right; share bottom-right. Narrow must stay stacked. Numbers and collapse stay 081. 「四個年度輸入」means those four figures, not year pickers.

Panda has `presets: []`, so Tailwind-like class names (`md:grid`, `md:grid-cols-2`) never become CSS. The only real `md:` utilities in `index.css` are `.md:flex` / `.md:block` / `.md:hidden`. A first pass that used dead utility names stacked as rows on desktop.

## Decision
1. **One DOM tree.** No second desktop/mobile dashboard. Narrow: `flex-direction: column` with DOM order figures → bars → share. Wide (`min-width: 768px`, same as `LedgerTable` `.md:flex`): CSS grid two columns; bars `grid-column: 1; grid-row: 1 / span 2`; KPIs column 2 row 1; share column 2 row 2.
2. **Named classes in `index.css`.** `.ft-cashflow-dashboard-layout` / `-kpis` / `-bars` / `-share`. Do not use Tailwind utility class names.
3. **No data-layer change.** Keep `calculateYearlyCashflow` / `calculateExpenseBreakdown`. No new chart library.
4. **Starts collapsed.** `defaultExpanded = false`. Title-row compact year summary stays when collapsed.

## Consequences
- **Positive**: Desktop uses the space; phone does not squeeze the bars. Layout CSS is real and matches other month-stats breakpoints.
- **Negative**: Feature CSS lives in `index.css` (same pattern as `.ft-ledger-toolbar`), not Panda recipes. Outer 081 panel still has two pre-existing `var(--ft-*, rgba)` fallbacks; out of this feature’s layout scope.
