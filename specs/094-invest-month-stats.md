# 094 Month-report personal invest stats from API

Living spec for AI context. ADR: [docs/adr/094-invest-month-stats.md](../docs/adr/094-invest-month-stats.md)

## Overview & Requirements

月度統計「投資」標的×月買入／賣出／淨投入與幣別合計來自 **`GET /api/stats/invest-year?year=`**。MUST NOT 掃本機全庫 `transactions` 組表。排程補登／position replay／Dashboard 近期投資／`/api/sync` 本相不變；slim pull 與 invest kinds 仍 sync 的策略見 ADR。

| ID | Requirement |
|----|-------------|
| FR-001 | Buy/sell/net grid from invest-year server read, not full local scan |
| FR-002 | Buy & sell (`kind IN ('buy', 'sell')`); skip soft-delete tx/position/instrument; TWD via server rates（123 擴充賣出取回金額與當月淨投入 `buy - sell`） |
| FR-003 | Same response: per-currency month totals for **buy** (`totals_by_currency`), **sell** (`sell_totals_by_currency`), and **net** (`net_totals_by_currency`) |
| FR-004 | Visible loading/error; no silent local full-ledger fallback |
| FR-005 | Refetch after personal sync when reconcile identity changes |
| FR-006 | Year switch loads that year’s invest stats |
| FR-007 | Schedule / replay / Dashboard recent invest / sync pull-push unchanged |
| FR-008 | Same session auth as other personal stats endpoints |

## Data Model

No D1 schema change.

| Field | Notes |
|-------|--------|
| InvestYearStats | `year` + `instruments[]` + `totals_by_currency` / `sell_totals_by_currency` / `net_totals_by_currency` |
| InvestBuySpendRow | `instrument_id`, `label`, `month_buy_twd` / `month_sell_twd` / `month_net_twd` (`YYYY-MM` → TWD); `month_spend_twd` = alias of buy |
| Client | Map `YYYY-MM` → `YYYY.MM`; loading/error + last-good |

## Contracts

`GET /api/stats/invest-year?year=YYYY`

- Auth: session (`requireUser`)
- `year` integer 1970–2100 (`yearRaw === String(year)`) or 400
- 200: `{ year, instruments, totals_by_currency }` via `jsonOk`
- Buy-spend / totals filters as FR-002–003; empty year → empty arrays/maps
- No change to `/api/sync`, `/api/stats/year`, `/api/stats/calendar`

## Architecture

- **API**: `apps/web/functions/api/stats/invest-year.ts` → `#fn/mcp/investYearStats`
- **UI**: `useMonthReportWorkspace` + `useYearStatsQuery(..., "invest-year")`; identity `[transactions, instruments, positions]`
- **Sync / schedule**: unchanged; strategy in ADR
- See ADR for dedicated endpoint vs year/calendar, and slim-pull sequencing
