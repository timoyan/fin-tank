# ADR 090: Transaction list via filtered API query

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

The personal「交易流水」UI filtered only the Zustand cache filled by incremental `/api/sync`. As history grew, date/category filters could miss server rows and scan large local arrays. Product wanted a **minimal** fix: query D1 for the list without changing sync scope (still full incremental personal pull for offline / net-worth / other features).

## Decision

1. **`GET /api/transactions`** — authenticated thin wrapper over existing MCP `listTransactions` (`from`, `to`, `category_id`, `funding_id`, `limit`, `cursor`). Invalid dates → 400.
2. **Personal UI always loads the list from that endpoint** (default date range = current local month first/last day). `listedTxs` MUST NOT be composed from sync-cache transactions. Sync continues unchanged and does not feed the list UI.
3. **`exclude_buy_sell`** — default `true` when the query is omitted (personal「交易流水」keeps excluding buy/sell). Callers that need buy/sell cash legs (098 tank 本月明細) pass `exclude_buy_sell=0`.
4. **Edit/delete** remain on the local store + sync-on-write path; open-edit may use a remote-mapped row for drawer fields if the id is not in cache.
5. **Category filter options** are limited to category ids present in the current date-scoped API result (keep the broader set while a single category is selected so the user can switch without clearing first).

## Consequences

- **Positive**: List reflects server truth for the selected range; sync / net-worth / offline cache paths stay intact; one SQL loader shared with MCP.
- **Negative**: New local writes may not appear until sync push + list refetch; first page is still capped at limit ≤ 100 — further pages load via `next_cursor` on near-bottom scroll; first page includes filter `total` for the header count (no separate total query on later pages).
