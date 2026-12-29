# ADR 104: Slim store-primary reads (post-P4 remaps)

**Date**: 2026-09-26  
**Status**: Accepted  

## Context

After P4 invalidate-only sync, pull no longer fills Zustand arrays for P0–P3 API-covered entities. Several UI surfaces still treated those store arrays as the only read source, so pickers and totals went empty after cold start even though dedicated GET＋`useMerged*` hooks already existed.

## Decision

1. **Remap call sites, not APIs** — Bill-pay／layout／invest／schedule／compose／tank／month／TankSummary／dashboard／ledger chrome switch to existing `useMergedBanks`／`Funding`／`CategoryCatalog`／`TankTypes`／`Instruments`／`Positions`／`BankBillPayments`／`SharedLedgers`／`SharedPortfolioBooks`／`LedgerCategories` (and related). No new REST routes, no sync push／D1 schema change.
2. **Batch ledger expenses ≤5** — Add `useMergedLedgerExpensesForLedgers(store, ledgerIds, enabled)` via `useQueries`＋`combine`＋`useMemo`, seeding the same InfiniteData／query key as `useMergedLedgerExpenses` so dashboard strip and ledger list share cache with detail. Cap at `MAX_LEDGER_EXPENSE_BATCH` (5); LedgerBooksPanel shows `—` for unfetched rows beyond the cap (selected ledger stays in the batch).
3. **Gates／FSD** — Enable with `usePersonalReadsEnabled`／`useSharedReadsEnabled(user!=null)`; features／widgets do not import AppContext solely for catalog gates.
4. **Out of scope** — Members／participants list GETs, invest slim pull, React Query persistence of `fin_tank_state` remain follow-ons.

## Consequences

- **Positive**: Empty-store＋successful GET paths keep pickers／labels／ledger totals usable after P4; LWW optimistic overlay unchanged; query keys reuse avoids double-fetch when opening a ledger from the strip.
- **Negative**: >5 open ledgers on the books list show placeholder totals until selected; first-page-only seed for the batch infinite key until detail fetches further pages.
- **Follow-ups**: Members／participants GETs; invest slim; optional RQ persist (see [docs/react-query-read-model.md](../react-query-read-model.md)).
