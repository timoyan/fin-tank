# ADR 115: Split shared read query modules

**Date**: 2026-10-02  
**Status**: Accepted  

## Context

`apps/web/src/shared/lib/useSharedReadQuery.ts` grew to ~911 lines / ~25 exports (shared ledgers, portfolio, expenses, rosters, merge overlays). Every shared GET change touched one god-file and raised review blast radius. RQ read-model and LWW overlay rules were already correct; the problem was structure.

## Decision

1. **Domain modules under `shared/lib/sharedRead/`** — `mapSharedRows` (mappers／EMPTY_*), `useSharedReadsGate`, `useSharedLedgersRead`, `useSharedPortfolioRead`, `useSharedExpensesRead`, `useSharedRostersRead`.
2. **Compatibility barrel** — Keep `@/shared/lib/useSharedReadQuery` re-exporting the frozen public symbol set. Call sites do not deep-import.
3. **Move-only** — No HTTP／queryKey／merge／batch-cap／sync changes. Existing `useSharedReadQuery.test.tsx` remains the gate via the barrel.
4. **Out of scope** — Generic `useMerged*` factory, sharing invite／members UI converge, native home, design-system migrations.

## Consequences

- **Positive**: Maintainer diffs stay domain-local; barrel preserves FR-003／SC-002; tests prove freeze.
- **Negative**: One extra directory hop when navigating from barrel to implementation.
- **Follow-ups**: Optional merge-factory DRY (codebase-health next cut #2).
