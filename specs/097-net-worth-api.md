# 097 Dashboard net worth from independent API

Living spec for AI context. ADR: [docs/adr/097-net-worth-api.md](../docs/adr/097-net-worth-api.md)

## Overview & Requirements

總覽與個人帳戶頁的淨資產合計／三分項（含水箱）來自 **`GET /api/stats/net-worth`**。MUST NOT 用本機全流水重算這些合計。帳戶列明細水位仍可讀本機物化 balance。本月 KPI／近期流水／`/api/sync` 本相不變。

| ID | Requirement |
|----|-------------|
| FR-001 | Authenticated read: tanks, portfolio, shared_books, total (TWD) |
| FR-002 | Dashboard + TankSummary totals from that read; not local transaction scan |
| FR-003 | Tanks = asset funding materialized balances only |
| FR-004 | Portfolio = personal positions × price → TWD |
| FR-005 | Shared_books = my equity in open shared books |
| FR-006 | Loading/error visible; last-good on failure |
| FR-007 | Refetch after personal sync when reconcile identity changes |
| FR-008 | Sync / year / recent unchanged; per-row tank list still local balances |

## Data Model

No D1 schema change.

| Field | Notes |
|-------|--------|
| NetWorthSnapshot | `tanks`, `portfolio`, `shared_books`, `total` (TWD) |

## Contracts

`GET /api/stats/net-worth`

- Auth: `requireUser`
- 200: `{ tanks, portfolio, shared_books, total }` via `jsonOk`
- No change to `/api/sync`, `/api/stats/year`, `/api/stats/recent`

## Architecture

- **API**: `apps/web/functions/api/stats/net-worth.ts` → `#fn/mcp/netWorth` (`getNetWorthSnapshot`)
- **Helpers**: `listFundingLocations`, `personalPositionsMarketTwd`, `sharedEquityForUser`
- **Client**: `shared/lib/netWorthApi.ts` + `useNetWorthQuery` (wraps `useReconcileGetQuery`); Dashboard hero + `TankSummary` card; per-row tanks still `getTanksWithBalances` (fundingLocations only)
- See ADR for dedicated endpoint vs extending year stats
