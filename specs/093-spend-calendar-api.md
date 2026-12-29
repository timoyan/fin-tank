# 093 Month-report spend calendar from API

Living spec for AI context. ADR: [docs/adr/093-spend-calendar-api.md](../docs/adr/093-spend-calendar-api.md)

## Overview & Requirements

月度統計「日曆」當月格內列來自 **`GET /api/stats/calendar?month=YYYY-MM`**。MUST NOT 掃本機全庫 `transactions` 組格。口徑：含轉帳；排除 soft-delete、buy/sell、系統／初始化。收支／投資／銀行與 `/api/sync` 本相不變。Slim sync／投資月統計／格內編輯 out of scope。

| ID | Requirement |
|----|-------------|
| FR-001 | Calendar rows from calendar-month server read, not full local scan |
| FR-002 | Filters: keep transfers; drop soft-delete, buy/sell, 系統／初始化 |
| FR-003 | Row fields enough for cell browse (date, amount, currency, category, transfer, note, sort) |
| FR-004 | Visible loading/error; no silent local full-ledger fallback |
| FR-005 | Refetch after personal sync completes post local write |
| FR-006 | Month navigation loads that month’s server rows |
| FR-007 | 收支／投資／銀行 + sync pull/push unchanged |
| FR-008 | Same session auth as other personal stats/list endpoints |

## Data Model

No D1 schema change.

| Field | Notes |
|-------|--------|
| SpendCalendarMonth | `month` (`YYYY-MM`) + `items[]` |
| SpendCalendarRow | `id`, `date`, `amount`, `currency`, `category_id`/`category_name`, `dest_funding_id`, `description`, `kind`, `updated_at` |
| Client | Group `items` → `Map<YYYY-MM-DD, rows>`; loading/error + last-good |

## Contracts

`GET /api/stats/calendar?month=YYYY-MM`

- Auth: session (`requireUser`)
- `month` required `YYYY-MM` (1970–2100) or 400
- 200: `{ month, items }` via `jsonOk`
- Filters as FR-002; empty month → `items: []`
- Over hard cap → 413 (no silent truncation)
- No change to `/api/sync` or `/api/stats/year`

## Architecture

- **API**: `apps/web/functions/api/stats/calendar.ts` → `#fn/mcp/spendCalendar` (`listSpendCalendarMonth`)
- **UI**: `SpendCalendarGrid` fetches on `calendarMonth` + `useSyncReconcileEpoch`; `MonthReportTabPanels` only passes `reportYear`
- **Sync**: unchanged
- See ADR for dedicated endpoint vs list/year-stats, and hard-cap trade-off
