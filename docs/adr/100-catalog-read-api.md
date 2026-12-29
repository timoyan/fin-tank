# ADR 100: Personal catalog read APIs (P1)

**Date**: 2026-09-24  
**Status**: Accepted  

## Context

After P0（099）unified personal projection GETs on TanStack Query, banks／funding／categories／tank-types were still read only via `/api/sync` merge. Water-level and account settings needed server catalog truth (including materialized funding balances) without stopping sync merge yet.

## Decision

1. **Four authenticated GETs** — `/api/banks`, `/api/funding` (`{ fundingLocations }` with materialized `balance`), `/api/categories` (`{ groups, categories }`), `/api/tank-types`. Sync-shaped rows including soft-delete tombstones. Helpers in `#fn/personalCatalog` (not MCP catalog shapes).
2. **Keys under `queryKeys.personal.catalog.*`** — prefix `["personal"]` so existing sync settle invalidate covers them.
3. **LWW overlay** — `mergeLwwRows(server, store)` matches `mergeServer.ts` (`server` wins only when `server.updated_at > local.updated_at`). Facades in `usePersonalCatalogQuery`.
4. **Primary surfaces** — TankSummary, FundingManager／BanksPanel／OtherFundingPanel, CategoryGroupsPanel, TankTypeManager. Writes stay store → sync push. Sync pull keys unchanged. No invest／loan／schedule／shared list APIs in this phase.
5. **Incidental pickers** MAY keep store-backed props when parents already pass arrays.

## Consequences

- **Positive**: Account／category／tank-type management share the personal-read path; funding balance is read, not recomputed; MCP contracts untouched.
- **Negative**: Dual path (API + sync merge) until P4; some drawers／pickers still store-sourced.
- **Follow-ups**: P2 personal domain lists (101, done); P3 shared; P4 invalidate-only sync.
