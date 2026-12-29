# Feature Specification: Desktop cashflow dashboard two-column layout

**Feature ID**: 085
**Created**: 2026-09-15
**Status**: Implemented

## 1. Overview & Requirements

### Context
On a wide month-stats 「收支」 view, the 081 cashflow dashboard is two columns: 12-month income/expense bars on the left; four yearly figures on the top right; expense-structure share on the bottom right. Narrow screens stay a single column (figures → bars → share). Totals and collapse stay 081. 「四個年度輸入」means those four figures (net, income, expense, average savings rate), not year pickers.

### Functional Requirements
- **FR-001**: Wide expanded board is two columns: left = 12-month bars; right-top = year net, year income, year expense, average savings rate; right-bottom = expense structure share for the active month.
- **FR-002**: Narrow expanded board is one column: four yearly figures, then bars, then structure share.
- **FR-003**: Yearly figures, bars, and share keep 081 meaning and empty/zero behaviour. This feature does not change how totals or percentages are calculated.
- **FR-004**: Collapse/expand still hides or shows the whole visual body. The board starts collapsed. Collapsed title-row summary remains.
- **FR-005**: Month selection from the bars and which month the share describes stay as in 081.
- **FR-006**: Mobile/PWA month-stats cards outside this dashboard are out of scope. Native Expo is out of scope.

### Success Criteria
- Wide: bars on the left; yearly figures plus structure share on the right; no sideways scroll of the board (SC-001).
- Narrow: figures, then bars, then share, one column (SC-002).
- Year net, income, expense, and savings rate match 081 for the same year of data (SC-003).
- Board starts collapsed. Collapse hides the body; expand restores the width-appropriate layout (SC-004).
- Existing month-stats typecheck and dashboard tests still pass (SC-005).

## 2. Data Model
No new entities. Reuses 081:

| Piece | Source |
|-------|--------|
| Yearly figures | `totalIncome`, `totalExpense`, `netBalance`, `averageSavingsRate` |
| Bars | `monthsData`, `maxBarValue` |
| Share | `calculateExpenseBreakdown` for the active month |

Layout is presentation only.

## 3. Layout Contract
`data-testid="cashflow-dashboard-layout"` wraps the expanded body. Collapsed / default: wrapper is not in the document; title row still shows the compact year summary.

Regions (real CSS in `apps/web/src/index.css`; Panda has no preset-base utilities):

| Test id | Class | Contents |
|---------|-------|----------|
| `cashflow-dashboard-kpis` | `.ft-cashflow-dashboard-kpis` | `dashboard-kpi-net` / `-income` / `-expense` / `-savings-rate` |
| `cashflow-dashboard-bars` | `.ft-cashflow-dashboard-bars` | `cashflow-bar-chart` |
| `cashflow-dashboard-share` | `.ft-cashflow-dashboard-share` | `expense-breakdown-bar` |

Wide (`min-width: 768px`): two columns — left bars (`grid-column: 1; grid-row: 1 / span 2`); right-top KPIs; right-bottom share.

Narrow: DOM order KPI grid, then bar chart, then breakdown bar (`flex-direction: column`).

## 4. Architecture & ADR Link
One DOM tree in `MonthCashflowDashboard`. No second desktop/mobile board. No Recharts/Chart.js. No API or native work. FSD stays in `features/month-report`.

- **Code**: `apps/web/src/features/month-report/ui/MonthCashflowDashboard.tsx`, `MonthCashflowDashboard.test.tsx`, `apps/web/src/index.css` (`.ft-cashflow-dashboard-*`)
- **ADR**: See [ADR 085: Desktop cashflow dashboard two-column layout](../docs/adr/085-desktop-cashflow-layout.md)
