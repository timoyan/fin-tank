# ADR 116: Merged read query factory + LWW rename

**Date**: 2026-10-02  
**Status**: Accepted  

## Context

Simple `useMerged*` hooks repeated the same TanStack Query + `useMemo` + LWW overlay boilerplate across personal catalog, personal domain, and shared list reads. The pure merge helper lived as `mergeCatalogRows` in `personalCatalogMerge.ts` even though callers included shared ledgers／portfolio／expenses and sync rhythm — the name implied personal-catalog-only.

## Decision

1. **`useMergedReadQuery` / `useMergedReadRows`** — thin factory in `shared/lib/useMergedReadQuery.ts`: run an existing query hook (or accept a query snapshot), then LWW-merge with caller store rows. Public `useMerged*` names and import paths stay frozen.
2. **`mergeLwwRows`** — rename from `mergeCatalogRows`／`personalCatalogMerge`; semantics unchanged (`updated_at` strict-greater wins; empty server → store slice).
3. **Migrate simple single-array merges** — banks, funding, tank types, ledger category templates; instruments, positions, schedules, bank bill payments; `useMergedSharedLedgers`, `useMergedSharedPortfolioBooks`.
4. **Keep specialized merges local** — dual overlay (`useMergedCategoryCatalog`, `useMergedLoansCatalog`), container-scoped (categories／expenses／capital／position txs), roster (`memberRosterMerge`), and batch `*ForLedgers`／`*ForBooks`.
5. **Out of scope** — sharing invite／Members UI converge, tx-list workspace slim, sync rhythm rewrite.

## Consequences

- **Positive**: New simple merge hooks are one-liners; naming matches read-model overlay (not “catalog only”).
- **Negative**: Passing a hook as an argument requires a stable function reference (already true for named query hooks).
- **Follow-ups**: codebase-health next cuts — slim `useTransactionListWorkspace`, sharing product-tree converge, optional `useClientSyncRhythm` pure-function move.
