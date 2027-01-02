# ADR 173: Retirement Workspace Simplification (Option A — Core 4 Inputs + Collapsible Advanced)

**Date**: 2027-01-02  
**Status**: Accepted  
**Supersedes**: Decision 3 (UI placement) of [ADR 125](./125-retirement-target-modes.md)

## Context

The retirement planner (`124-retirement-plan`, `125-retirement-target-modes`) accumulated ~5,900 lines of frontend code, 3 separated sub-tabs (`pool` / `pensions` / `params`) defaulting to `pool`, and a monolithic `ParamsAndEventsSection.tsx` (763L) + repetitive `TaiwanPensionsSection.tsx` (596L). New users had to navigate multiple tabs and 16+ upfront controls without a clear one-line verdict answering whether they are on track to retire.

## Decision

1. **Adopt Option A (UI-only single-page flow with zero schema/API/sync changes)**:
   - Replace the 3 sub-tabs in `RetirementLayout.tsx` with a top-to-bottom single-page flow: `RetirementVerdictBanner` → `RetirementCoreInputsCard` (4 core inputs + 6-month suggested expense) → `RetirementKpiStrip` (slimmed; target-mode bar moved to advanced) & `DividendCoverageSummaryCard` → `RetirementTrajectoryChart` → 4 default-collapsed `RetirementCollapsibleSection` panels with live summaries (`target_mode` & assumptions, asset pool & external assets, cashflow events, optional Taiwan pensions) → `RetirementYearTable`.
   - Defer Option B (3-step wizard) and Option C (merging `retirement_external_assets` and `retirement_cashflow_events` tables) to avoid D1 migration, offline sync compatibility, and AI chat/MCP churn.
2. **Extract pure verdict model (`verdictSummary.ts`)**:
   - Compute structured verdict tone/variant/params in `features/retirement-plan/lib/verdictSummary.ts`, guarding `pension_covered` with `targetMode === "living_expense" && depletionAge === null`, aligning `living_shortfall` gap with `liquidPoolTwd`, and showing the 3-step quick-start guide when `currentPoolTwd <= 0 && pre_retire_monthly_contribution <= 0`.
3. **Decompose monolithic forms & share pension shell**:
   - Split `ParamsAndEventsSection.tsx` into `RetirementCoreInputsCard.tsx`, `AdvancedAssumptionsSection.tsx` (with per-field `prevPlanRef` diffing so immediate preset clicks never clobber unsaved rate/horizon drafts), and `CashflowEventsSection.tsx`; remove the superseded monolith and keep `features/retirement-plan/index.ts` free of dead exports.
   - Extract `PensionPillarCard.tsx` for the 3 Taiwan pension pillars with bottom-aligned responsive field grids (`alignItems: "end"`) and `InlineNumericInput` `whiteSpace: "pre-line"` support.
4. **Controlled accessible collapsibles & 4-locale glossary hints**:
   - Use `<button aria-expanded>` in `RetirementCollapsibleSection.tsx` (consistent across iOS Safari PWA, RTL, and Playwright) and add one-line glossary hints across `zh-TW`, `en`, `ja`, and `ko`.

## Consequences

- **Positive**: Upfront form controls drop from 16+ to 4; users get an immediate verdict and can complete a meaningful projection in under 60 seconds; zero D1 migration or sync risk; all 4 locales stay in parity (`check:i18n`).
- **Negative**: Power users adjusting target modes or Taiwan pensions need one extra click to expand the corresponding collapsible section (mitigated by live status summaries on every collapsed header).
