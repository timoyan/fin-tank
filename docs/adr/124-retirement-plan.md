# ADR 124: Personal Retirement Plan (`/retirement`)

**Date**: 2026-11-16  
**Status**: Accepted (extended by [ADR 125](./125-retirement-target-modes.md))  

## Context

Users needed a dedicated personal retirement asset/pension ledger and deterministic multi-year cashflow projection combining existing system assets (personal funding tanks, personal investment holdings, and the signed-in user's personal equity share in shared portfolio books), standalone external retirement assets (such as savings insurance), active personal loan payoff cashflow release, phased milestone events, and Taiwan's three-pillar statutory retirement system—with offline capability and multi-device LWW sync without altering existing personal net worth or tank balances.

## Decision

1. **Three personal LWW-synced D1 tables + dedicated read endpoint (`sql/schema.sql`, `sql/migrate_retirement_v1.sql`)**:
   - Store retirement data in `retirement_plans`, `retirement_external_assets`, and `retirement_cashflow_events` keyed by `(user_id, id)` with `(user_id, updated_at)` indexes and soft deletes (`is_deleted`).
   - Serve reads via `GET /api/retirement` (`apps/web/functions/api/retirement.ts` → `listRetirementDomain` in `#fn/personalDomain`), push changes via `POST /api/sync` (`PERSONAL_CHANGE_KEYS` in `#fn/syncScope` and `@/shared/sync/syncScope`), probe high-water `MAX(updated_at)` under the `"retirement"` invalidate domain (`#fn/syncInvalidateProbes`), and merge React Query cache with the single Zustand store via `useMergedRetirementDomain` (`useMergedReadQuery`), keeping `GET /api/sync` pulls free of raw retirement row payloads.
2. **Read-only client-side linked asset pool + isolated external assets (`features/retirement-plan/lib/assetPool.ts`)**:
   - Compute linked asset totals client-side from already-cached personal tanks (`getTanksWithBalances`), personal holdings (`getPositionViews`), and signed-in user's equity share in active shared portfolio books (`getBookPartyCapitalViews`, matched by `member_user_id === userId`, skipping closed or deleted books), converting non-TWD amounts via `toTWD` with a non-blocking missing-rate notice.
   - Keep external retirement assets isolated in the retirement domain so they never alter Dashboard / Personal net worth or funding tank balances (Constitution III).
3. **Loan cashflow-release model (`features/retirement-plan/lib/loanCashflow.ts`)**:
   - Integrate active non-deleted personal loans (`status !== "paid_off"`, `balance > 0`, `payment_amount > 0`) via `buildLoanCashflowSchedule`, adding scheduled payments until each loan's derived payoff year and dropping strictly to `0` afterward rather than subtracting loan principal directly from the starting retirement asset pool.
4. **Editable Taiwan three-pillar pension calculators (`features/retirement-plan/lib/pensions.ts`)**:
   - Implement pure calculators (`computeLaborInsurancePension`, `computeLaborPensionProjection`, `computeNationalPension`) initialized with 2026 statutory defaults (`21,103` TWD insured base, `4,049` TWD Formula A supplement), enforcing Formula B whenever Labor Insurance Old-Age Pension is also enabled, surfacing the 15-year combined threshold hint when applicable, routing Labor Pension `lump_sum` vs `monthly` payout modes cleanly, and supporting manual overrides.
5. **Four-bucket compounding, real/nominal deflator, and pure SVG chart (`features/retirement-plan/lib/projectionEngine.ts`, `RetirementTrajectoryChart.tsx`)**:
   - Compound cash tanks, investments, external assets, and the Labor Pension individual account separately, halting positive returns on depleted buckets (`<= 0`).
   - Compute nominal yearly cashflows internally and derive real ("今日購買力") figures via `(1 + inflation)^t` for synchronous client-side recomputation without extra dependencies; render the trajectory chart in pure SVG using `--ft-*` design tokens.
6. **Symmetric responsive routing & FSD layout (`features/retirement-plan`, `widgets/retirement-workspace`, `pages/retirement`)**:
   - Map desktop `/retirement` ↔ mobile `/more?tab=retirement` (`urlPageUi.ts`, `MORE_TABS`, `AppHeader`, `MoreLayout`, and `scripts/spa-shell-pages.mjs` emitting `dist/retirement.html`).

## Consequences

- **Positive**: Offline-first editing with multi-device LWW sync parity, synchronous client-side simulation recomputation, zero new npm dependencies, zero contamination of personal net worth / tank balances, and clean extensibility (later extended by [ADR 125](./125-retirement-target-modes.md)).
- **Negative**: Existing remote D1 deployments require running additive migrations `sql/migrate_retirement_v1.sql` and `sql/migrate_retirement_v2_targets.sql`; statutory baseline defaults require user adjustment if Taiwan regulations change.
