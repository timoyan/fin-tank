# ADR 125: Switchable Retirement Calculation Methods & Target Modes

**Date**: 2026-11-16  
**Status**: Accepted  

## Context

The initial retirement planner (`124-retirement-plan`) derived the FIRE target exclusively via a hardcoded 4% Safe Withdrawal Rate (`post_retire_monthly_expense * 12 * 25`) without deducting government/occupational pensions or letting users plan toward a desired monthly passive income stream or a target asset balance at retirement or end of life.

## Decision

1. **Additive scalar columns on `retirement_plans` (`sql/migrate_retirement_v2_targets.sql`, `sql/schema.sql`)**:
   - Extend `retirement_plans` with `target_mode`, `swr_pct`, `deduct_pensions_from_target`, `target_monthly_passive_income_twd`, `target_final_asset_twd`, and `final_asset_checkpoint` carrying conservative defaults (`'living_expense'`, `4.0`, `0`, `60000`, `10000000`, `'life_expectancy'`) instead of nesting settings into a single JSON blob, keeping SQL upserts (`#fn/syncPush/personal`) and D1 reads (`#fn/personalDomain`) strongly typed and backward compatible.
2. **Three mutually switchable target modes with outflow invariance (`projectionEngine.ts`)**:
   - **`living_expense`** (default): `annualFromPortfolio = deduct_pensions_from_target ? max(0, post_retire_monthly_expense * 12 - totalMonthlyPensionTwd * 12) : post_retire_monthly_expense * 12`, capitalized at `100 / clampedSwrPct` (`[0.5, 20]`).
   - **`passive_income`**: Uses `target_monthly_passive_income_twd * 12` as the goal benchmark (with optional monthly pension deduction), while exposing `currentPortfolioMonthlyPassiveTwd` from `liquidPoolTwd` (avoiding double counting Labor Pension `currentBalance`) and keeping simulation annual living outflows anchored to `post_retire_monthly_expense` (FR-006).
   - **`final_asset`**: Evaluates `target_final_asset_twd` against projected end-of-year wealth at either `target_retirement_age` or `life_expectancy_age` in the active `display_mode` (`real` vs `nominal`), reporting `checkpointProjectedTwd` and `checkpointSurplusTwd`.
   - When Labor Pension is configured as `lump_sum`, only ongoing monthly annuities (`Labor Insurance + National Pension`) count toward monthly pension deduction; the lump sum enters the asset pool at claim age.
3. **Synchronized UX placement (`RetirementKpiStrip` + `ParamsAndEventsSection`)** *(UI placement superseded by [ADR 173](./173-retirement-simplification.md): moved into the collapsible `AdvancedAssumptionsSection`)*:
   - Expose quick mode switching, SWR presets/input, and pension deduction toggle directly in `RetirementKpiStrip` alongside synchronized full inputs in `ParamsAndEventsSection` so KPI/chart recalculation happens immediately without navigating tabs.

## Consequences

- **Positive**: Existing 4%-rule users see unchanged numbers until modified; users can stress-test SWR (`0.5%–20%`), credit monthly statutory pensions, and plan for monthly passive cashflow or estate/checkpoint wealth targets with full D1 LWW sync parity.
- **Negative**: `retirement_plans` D1 deployments running v1 schema require running `sql/migrate_retirement_v2_targets.sql` before pushing/reading the 6 new columns.
