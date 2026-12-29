# ADR 117: Slim transaction list workspace

**Date**: 2026-10-02  
**Status**: Accepted  

## Context

`useTransactionListWorkspace.ts` grew to ~803 lines after 073 moved store／filter／form orchestration out of the Panel. List RQ (infinite GET, optimistic reconcile, sync-gated invalidate) and compose (drawer form, handlers, `fin-quick-add`) shared one file, so list bugs and form bugs always co-reviewed.

## Decision

1. **`transactionListRemote.ts`** — pure map／sort／filter-match／optimistic list patch helpers.
2. **`useTransactionListRemote`** — filters, `useInfiniteQuery` for GET `/api/transactions`, delayed loading, LWW overlay from store, `scheduleListReconcile` after writes.
3. **`useTransactionListCompose`** — drawer form state, save／transfer／delete／quick-add handlers; receives remote reconcile + catalog deps.
4. **Thin `useTransactionListWorkspace`** — load catalogs／store, assemble remote + compose, return the **same flat object** Panel／ComposeHost already destructure (zero import churn).
5. **Out of scope** — new product infinite-scroll UX (existing `fetchMoreListedTxs` + Panel observer stay); sharing converge; sync rhythm rewrite.

## Consequences

- **Positive**: List vs compose diffs stay local; orchestrator ~168 lines.
- **Negative**: One extra hop when tracing a handler from Panel to compose.
- **Follow-ups**: codebase-health next — sharing product-tree converge, optional `useClientSyncRhythm` pure-function move.
