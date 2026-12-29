# 098 Tank monthly details from transactions API

Living spec for AI context. ADR: [docs/adr/098-tank-month-api.md](../docs/adr/098-tank-month-api.md)

## Overview & Requirements

Personal 水箱「本月明細」列表來自 **`GET /api/transactions`**（`funding_id`＋當月 `from`/`to`）。MUST NOT 用本機 sync-cache cash／轉帳組列表。個人「交易流水」仍預設排除 buy|sell。`/api/sync` 不變。

| ID | Requirement |
|----|-------------|
| FR-001 | List from authenticated transactions API; funding_id + local month bounds |
| FR-002 | Include transfers and buy/sell (`exclude_buy_sell=0` for this consumer) |
| FR-003 | Personal tx list still default-excludes buy/sell |
| FR-004 | Loading/error visible; no local cash fallback on failure |
| FR-005 | Empty success →「本月尚無交易紀錄」 |
| FR-006 | Transfer／invest／cash title and amount signs match prior dialog |
| FR-007 | Sync pull/push unchanged |
| FR-008 | Tank row balances / net-worth stay on existing paths |

## Data Model

No D1 schema change. Rows = existing `TransactionListItem` shape.

## Contracts

`GET /api/transactions?funding_id=&from=&to=&limit=&exclude_buy_sell=`

- Auth: `requireUser`
- `exclude_buy_sell`: default `true`; `0`/`false`/`no` includes buy/sell
- Body: `{ items, next_cursor? }` via `jsonOk`
- Dialog: limit 100, no cursor UI

## Architecture

- **API**: `apps/web/functions/api/transactions.ts` → `listTransactions` / `parseExcludeBuySell`
- **UI**: `TankMonthlyDetailsDialog` + `useReconcileGetQuery`; `syncStatus` from PersonalLayout
- **Removed**: `features/tank-monthly-details` / `getTankMonthlyDetails`
- See ADR for reuse vs new endpoint
