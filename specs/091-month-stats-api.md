# 091 Personal month-report year stats API

Living spec for AI context. ADR: [docs/adr/091-month-stats-api.md](../docs/adr/091-month-stats-api.md)

## Overview & Requirements

Personal「月度統計」**收支**看板與科目表格／CSV 的數字來自 **`GET /api/stats/year`**（D1 後端依年彙總）。MUST NOT 用本機 `getYearProjections`／掃全庫 `transactions` 填這些數字。`/api/sync` 範圍與節奏不變。日曆／投資統計／原生 out of scope。

| ID | Requirement |
|----|-------------|
| FR-001 | Auth year API: 12 months income/expense/net + by_category TWD |
| FR-002 | Exclusions match Web month projection (soft-delete, transfer, buy/sell, 系統／初始化); TWD via locked rate then rates table |
| FR-003 | 收支看板 only from API projections |
| FR-004 | Ledger table + CSV same projections source |
| FR-005 | Visible loading/error; no silent local full-ledger fallback |
| FR-006 | Year change refetches |
| FR-007 | Sync unchanged |
| FR-008 | Calendar / invest / native OOS |

## Data Model

No schema migration. Read model:

| Field | Notes |
|-------|--------|
| YearCashflowStats | `year` + 12 `months` |
| MonthCashflowStats | `month` (`YYYY-MM`), `income_twd`, `expense_twd`, `net_twd`, `investment_pnl_twd`, `by_category[]` |
| CategoryAmount | `category_id`, signed `amount_twd` (duplicate id → last wins) |

## Contracts

`GET /api/stats/year?year=YYYY`

- Auth: session (`requireUser`)
- `year` integer 1970–2100 or 400
- Body: `{ year, months[12] }` via `jsonOk`
- Empty year → zeros / empty `by_category`, not an error

## Architecture

- **API**: `apps/web/functions/api/stats/year.ts` → `#fn/mcp/yearStats` (`getYearCashflowStats` / `aggregateYearCashflow`)
- **UI**: `useMonthReportWorkspace` fetches on `reportYear` + `transactions` identity; maps `YYYY-MM` → `YYYY.MM` projections; `MonthReportTabPanels` loading/error banners (last-good retained on error)
- **Sync**: unchanged
- See ADR for trade-offs (year endpoint vs per-month; last-good on failed year switch)
