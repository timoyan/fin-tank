# ADR 122: Split operating cashflow and investment P&L in month stats & report

**Date**: 2026-11-15  
**Status**: Accepted  

## Context

Previously, personal investment P&L transactions (`kind` in `dividend`, `fee`, `realized`, or categories under the `投資` category group) were aggregated directly into monthly operating income (`income_twd` / `totalIncome`) and operating expense (`expense_twd` / `totalExpense`). A large realized stock loss or fee spike distorted monthly living expenses, net balance, savings rate, and expense category breakdown percentages.

## Decision

1. **Dual-signal investment P&L classification (`isInvestmentPnlForMonthStats`)**:
   - Backend D1 month/year stats (`#fn/mcp/projections` and `#fn/mcp/yearStats`) classify non-`buy`/`sell` transactions as investment P&L when `kind` is `"dividend"`, `"fee"`, or `"realized"`, or when `group_name === "投資"`.
   - Operating `income_twd`, `expense_twd`, and `net_twd` exclude those rows; `investment_pnl_twd` sums their signed TWD net amount; `by_category` continues to return all non-system categories so the Month Report table retains the `投資` group rows.
2. **Frontend Month Report & Cashflow Chart separation**:
   - `monthReportSummary` and `calculateExpenseBreakdown` exclude `groupName === "投資"` (`INVESTMENT_REPORT_GROUP_NAME`) from operating `totalIncome`, `totalExpense`, `netBalance`, `savingsRate`, and the expense pie/bar breakdown, while returning `investmentPnl` (and `totalInvestmentPnl` on `YearlyCashflowSummary`).
   - `LedgerTable` adds a 5th sticky footer row (`投資損益`), and `MobileLedgerCards` displays a separate `投資損益` row in the monthly summary card whenever `investmentPnl !== 0`.

## Consequences

- **Positive**: Monthly living expenses, savings rate, and expense breakdown reflect true operating cashflow without losing visibility into monthly investment P&L details in the Month Report.
- **Negative**: Desktop Month Report footer grows from 4 to 5 sticky rows; if a user manually assigns a `realized`/`dividend`/`fee` transaction to a category outside the `投資` group, backend (`kind` + group) and frontend (`by_category` group) totals can diverge.
