# ADR 102: Shared ledger／portfolio read APIs (P3)

**Date**: 2026-09-25  
**Status**: Accepted  

## Context

After P0–P2 personal reads on TanStack Query, shared ledgers／expenses／categories and portfolio books／capital events were still read only via `scope=ledgers` sync merge into Zustand. Dashboard「活躍共享」and `/share` primary lists needed server-backed reads, and `ledger_dirty`／poll settle needed a shared invalidate vocabulary without invalidating personal queries on personal-only settles.

## Decision

1. **Five authenticated GETs** — `/api/ledgers`, `/api/ledgers/:ledgerId/expenses` (keyset cursor), `/api/ledgers/:ledgerId/categories`, `/api/portfolio-books`, `/api/portfolio-books/:bookId/capital-events`. Sync-shaped rows including soft-delete tombstones. Helpers in `#fn/sharedReads`. Portfolio paths extend the existing `/api/portfolio-books/*` namespace (not `/api/portfolio/books`).
2. **Query keys under `queryKeys.shared.*`** — first segment `"shared"`, deliberately **not** under `["personal"]`, so personal-only settle cannot refetch shared lists (FR-016／US4).
3. **Invalidate matrix** — `useClientSyncRhythm`: `personal`｜`all` → `["personal"]`; `ledgers`｜`all` → `["shared"]`; first settle of a session opens the reads gate without invalidate; boot clears both caches. Existing `ledger_dirty` → `triggerSync("ledgers")` inherits shared refresh; no `portfolio_dirty`.
4. **Facades** — `useSharedReadQuery` over `usePersonalGetQuery`／`useInfiniteQuery` + `mergeLwwRows`; container-scoped merges filter **both** server and store rows by `ledger_id`／`book_id` (guards keepPreviousData flicker). Gate: session + `usePersonalReadsEnabled`.
5. **Primary call sites** — LedgerBooksPanel／drawer, PortfolioBooksPanel／Drawer／CapitalPanel, useDashboardWorkspace active-shared strip. Writes and sync merge of shared keys unchanged. Members／invites／receipts APIs untouched.

## Consequences

- **Positive**: `/share` and dashboard shared strips share the P0–P2 read-model path; personal and shared invalidate families stay independent; expenses paginate without dumping the full table into one GET.
- **Negative**: Dual path continues (API + sync merge) until P4; members／participants／receipts still store／sync; no dedicated `portfolio_dirty`.
- **Follow-ups**: P4 invalidate-only sync pull; optional `portfolio_dirty`; optional member-list dedicated reads.
