# 090 Transaction list query by filter

Living spec for AI context. ADR: [docs/adr/090-tx-list-query.md](../docs/adr/090-tx-list-query.md)

## Overview & Requirements

Personal「交易流水」lists rows from **`GET /api/transactions` only** (D1 via `listTransactions`). Default date filter is the **current local month** (first → last day); clear resets to that and clears category. `/api/sync` stays full incremental personal pull and **does not feed the list UI**.

| ID | Requirement |
|----|-------------|
| FR-001 | List rows only from `GET /api/transactions`; never compose list from sync-cache txs |
| FR-002 | Default from/to = month start/end; clear → same defaults + clear category |
| FR-003 | Loading / error visible; on failure do not silently show sync-cache rows |
| FR-004 | Sync scope/rhythm unchanged; sync does not feed list UI |
| FR-005 | Auth + soft-delete excluded; personal list excludes buy/sell kinds |
| FR-006 | No text search, funding filter UI, or infinite scroll in this slice |
| FR-007 | Edit/delete via local store + sync; missing local row may limit edit |

**Out of scope**: stop/shrink full sync; text search; funding filter UI; infinite scroll; net-worth rewrite; shared-ledger tx list; native parity.

## Data Model

No schema migration. Read model:

| Field | Notes |
|-------|--------|
| TransactionListItem | id, date, amount, currency, exchange_rate, category_id, category_name, source/dest funding, description, kind, updated_at |
| UI filters | filterFrom, filterTo, filterCategoryId (dates default to current month) |

Soft rules: `is_deleted = 0`; with `exclude_buy_sell` omit buy/sell; `user_id` = session user.

## Contracts

`GET /api/transactions?from=&to=&category_id=&funding_id=&limit=&cursor=&exclude_buy_sell=`

- Auth: session (`requireUser`)
- Dates: `YYYY-MM-DD` or 400
- `exclude_buy_sell`: default `true` when omitted; `0`/`false`/`no` includes buy/sell (tank 本月明細)
- Body: `{ items, next_cursor? }` via `jsonOk`
- Personal list UI omits the flag (keeps default exclude)

## Architecture

- **API**: `apps/web/functions/api/transactions.ts` → `#fn/mcp/transactionsList`
- **UI**: `useTransactionListWorkspace` fetches on filter/epoch change; `listedTxs` = remote only; category select `allowedCategoryIds` from date-scoped result
- **Sync**: unchanged (`runClientSync` / sync API not modified for this feature)
- See ADR for trade-offs (list vs sync decoupling; page size ≤ 100)
