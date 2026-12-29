# 095 Dashboard recent cash & invest lists from API

Living spec for AI context. ADR: [docs/adr/095-dashboard-recent-api.md](../docs/adr/095-dashboard-recent-api.md)

## Overview & Requirements

總覽「近期交易／投資流水」來自 **`GET /api/stats/recent`**。MUST NOT 掃本機全庫 `transactions` 組兩條列表。本月 KPI／淨資產／共享／`/api/sync` 本相不變。Slim sync out of scope.

| ID | Requirement |
|----|-------------|
| FR-001 | Cash recent from server read, not full local scan |
| FR-002 | Invest recent from same response with kind/instrument/qty |
| FR-003 | Cash excludes soft-delete + invest kinds; invest = invest kinds only |
| FR-004 | Newest-first; default cap 5 each |
| FR-005 | Visible loading/error on both strips; no silent local rebuild |
| FR-006 | Refetch after personal sync when reconcile identity changes |
| FR-007 | Month KPI / net worth / shared / sync unchanged |
| FR-008 | Session auth like other personal stats endpoints |

## Data Model

No D1 schema change.

| Field | Notes |
|-------|--------|
| DashboardRecent | `cash[]` + `invest[]` |
| RecentCashRow | id, date, amount, currency, category_id/name, description, kind |
| RecentInvestRow | id, date, amount, currency, kind, kind_label, instrument_label, quantity |

## Contracts

`GET /api/stats/recent?limit=5`

- Auth: `requireUser`
- `limit` optional integer 1–20 (default 5) or 400
- 200: `{ cash, invest }` via `jsonOk`
- Filters/order as FR-003–004
- No change to `/api/sync`, `/api/transactions`, year/calendar/invest-year stats

## Architecture

- **API**: `apps/web/functions/api/stats/recent.ts` → `#fn/mcp/dashboardRecent`
- **UI**: `useDashboardWorkspace` + `useReconcileGetQuery("stats/recent")`; banners on cash and invest sections
- **本月流水表**（`DashboardWorkspace`）：`buildDashboardMonthCashRows` 合併當月本機 `transactions` 與 `stats/recent` 的 cash 列（以 `id` union；`recent` 後寫可覆寫）。讓僅伺服器寫入（例如 MCP）在 `personal_dirty` invalidate 後仍出現在總覽，同時保留 store 內當月全量列。
- **Sync**: unchanged
- See ADR for dedicated endpoint vs list API
