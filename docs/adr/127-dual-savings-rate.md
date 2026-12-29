# ADR 127: Dual Savings Rate Tracking (Broad & Liquidity Savings Rates)

**Date**: 2026-11-25  
**Status**: Accepted  

## Context

Previously, Month Report surfaces (`MonthCashflowDashboard`, `LedgerTable`, and `MobileLedgerCards`) calculated a single undifferentiated `儲蓄率 = (totalIncome - totalExpense) / totalIncome`. This created two blind spots for long-term personal finance tracking:
1. Mortgage principal repayments (`Loan.kind === "mortgage"`) and voluntary labor pension contributions (`勞退自提`) reduce take-home or cashflow surplus like consumption expenses, making users who aggressively pay down housing principal or withhold additional pension look like low savers.
2. Conversely, holding substantial illiquid home equity or retirement pension balance makes it hard to verify whether liquid cash plus net stock/fund investments can still fund emergency reserves, travel budgets, and discretionary investing.

## Decision

1. **Pure frontend projection over existing personal read queries (zero D1 / API / sync changes)**:
   - Compute both rates and the 4-component breakdown purely inside `@/features/month-report` (`lib/dualSavings.ts`, `lib/monthReportSummary.ts`, `lib/cashflowChartData.ts`) by composing already-cached personal queries: `GET /api/stats/year` (`projections` in TWD), `GET /api/stats/invest-year` (`investRows` personal `monthNet` in TWD), `useMergedLoansCatalog` (`/api/loans`), and `useMergedRetirementDomain` (`/api/retirement`).
   - Do not add manual category-mapping fields, D1 columns, or new Workers endpoints (Q1 = Option A). Keep existing `savingsRate` and `averageSavingsRate` aliases equal to liquidity savings rate for backward compatibility (`dualSavingsContext` optional).

2. **Authoritative component extraction, accounting identities, and denominator calibration**:
   - **Mortgage principal (`mortgagePrincipalTwd`)**: Aggregate non-deleted `Loan` rows (`is_deleted !== 1`) with `kind === "mortgage"` (including `status === "paid_off"` so mid-year payoffs keep credit for months paid; excluding `personal_credit` / `other` loans and `投資`-group categories). Outflows contribute `Math.max(0, -raw)`.
   - **Voluntary labor pension (`voluntaryPensionTwd`) & no double-counting denominator calibration**:
     - Scan non-deleted non-`投資` categories whose trimmed name contains `"勞退自提"`.
     - If the category belongs to an income-positive group (`groupMonthTotal(group, monthData) > 0`, e.g., `薪資明細`), the deduction already lowered `totalIncome`, so it goes into `pensionDeductedFromIncome`; otherwise it was counted inside `totalExpense` (`pensionInExpense`) where `totalIncome` is already gross.
     - Fallback (`voluntaryPensionSource = "retirement_plan"`): only when a month has zero recorded `勞退自提` transactions (`txVoluntaryPension === 0`) and `totalIncome > 0`, apply `monthlySalary * voluntaryRatePct / 100` from the latest enabled active `RetirementPlan.labor_pension` and add it to `pensionDeductedFromIncome`.
   - **Exact formulas (computed via `currency.js`)**:
     - `liquiditySavingsTwd = totalIncome - totalExpense`
     - `cashRetentionTwd = liquiditySavingsTwd - investNetTwd` (`cashRetentionTwd + investNetTwd === liquiditySavingsTwd` holds even in net-sell months)
     - `broadSavingsTwd = liquiditySavingsTwd + mortgagePrincipalTwd + voluntaryPensionTwd`
     - `liquidityIncomeTwd = totalIncome`; `broadIncomeTwd = totalIncome + pensionDeductedFromIncome`
     - Rates divide numerators by their respective income bases and return `null` (rendered as `"-"`) whenever the denominator is `<= 0`.

3. **Shared UI presentation & scope boundary (Q2 = Option A)**:
   - Extract shared pure presentational `<SavingsBreakdownDetails />` (`<dl>`/`<dt>`/`<dd>`, `--ft-wash-subtle` surface, `tabular-nums`, `--ft-*` tokens only) reused by `MonthCashflowDashboard` (with full-year vs `selectedMonth` scope switching) and `MobileLedgerCards` (44px touch targets `var(--ft-touch-min)`).
   - Expand `LedgerTable` sticky footer from 5 to 6 rows (`rowsFromBottom` `5`→`0`: 當月結餘, 總收入, 總支出, 廣義儲蓄率, 流動性儲蓄率, 投資損益) with 4-component hover `title` tooltips, and append both rates to `CashflowBarChart` SVG `<title>`.
   - Leave `/dashboard` overview header unchanged and defer persisted dual target-threshold settings.

## Consequences

- **Positive**: Zero D1 schema migration or API payload growth; users without mortgages or voluntary pension see identical figures with `broadSavingsRate === liquiditySavingsRate`; salary-withheld vs expense-recorded `勞退自提` and early mortgage prepayments calibrate cleanly without >100% rate inflation.
- **Negative**: Desktop `LedgerTable` adds one extra sticky footer row (`6` rows × `42px` height), and `useMonthReportWorkspace` subscribes to existing `useMergedLoansCatalog` / `useMergedRetirementDomain` personal read queries alongside year stats.
