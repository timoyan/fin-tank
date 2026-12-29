# 123 統計投資頁籤顯示買賣金額變化與淨投入（Personal Investment Monthly Buy/Sell & Net Flow Stats）

Living spec for AI context. ADR: [docs/adr/123-invest-month-net-flow.md](../docs/adr/123-invest-month-net-flow.md)

## 1. Overview & Requirements

擴充個人月度統計「投資」頁籤，同時聚合各投資標的每月的「買入金額（`kind = 'buy'`）」、「賣出實際取回金額（`kind = 'sell'` Proceeds）」與「當月淨投入（`買入 - 賣出`）」，並在桌面表格與手機卡片呈現各標的買賣變化明細及原幣別「總買入、總賣出、淨投入」合計。

| ID | Requirement |
|----|-------------|
| FR-001 | `GET /api/stats/invest-year`（`getInvestYearStats` / `aggregateInvestYearStats`）MUST 同時查詢與聚合 `kind IN ('buy', 'sell')` 的未軟刪個人投資交易（略過軟刪之 `position` 與 `instrument`）。 |
| FR-002 | 每個 `InvestBuySpendRow` MUST 包含 `month_spend_twd`（相容別名）、`month_buy_twd`、`month_sell_twd`（賣出實際取回正值 TWD）與 `month_net_twd`（`buy_twd - sell_twd`）；該年度任一月份有買入或賣出即納入 `instruments`。 |
| FR-003 | `InvestYearStats` MUST 回傳按原幣別分組之月度買入合計 `totals_by_currency`、賣出合計 `sell_totals_by_currency` 與淨投入合計 `net_totals_by_currency`（`buy - sell`）。 |
| FR-004 | 前端 `PersonalInvestMonthRow`（`personalInvestMonthStats.ts`、`useMonthReportWorkspace.ts`）MUST 映射 `monthSpend`、`monthSell`、`monthNet`，並對舊快取提供 fallback。 |
| FR-005 | 桌面版 `InvestmentStatsTable` 儲存格 MUST 顯示當月淨投入（`net > 0` 為 `var(--ft-danger-rose)`、`net < 0` 為 `var(--ft-success)`）與買／賣明細副標；底部 Footer 為各幣別呈現「總買入」、「總賣出」、「淨投入」三列 sticky 合計。 |
| FR-006 | 窄螢幕 `MobileInvestCards` 頂部摘要卡片 MUST 依幣別呈現當月「淨投入」、「總買入」、「總賣出」；下方標的明細卡片將 `buy > 0 \|\| sell > 0` 視為非零活動項目並顯示買／賣明細。 |

## 2. Data Model

無 D1 schema 變更。

| Type | Module | Fields |
|------|--------|--------|
| `InvestBuySpendRow` | `#fn/mcp/investYearStats` | `instrument_id`, `label`, `month_spend_twd`, `month_buy_twd`, `month_sell_twd`, `month_net_twd` |
| `InvestYearStats` | `#fn/mcp/investYearStats` | `year`, `instruments[]`, `totals_by_currency`, `sell_totals_by_currency`, `net_totals_by_currency` |
| `PersonalInvestMonthRow` | `@/features/month-report/lib/personalInvestMonthStats` | `instrumentId`, `label`, `monthSpend`, `monthSell?`, `monthNet?` |

## 3. API Contracts

### `GET /api/stats/invest-year?year=YYYY`

- Auth: session (`requireUser`)
- Response (`200 OK`): `{ year, instruments, totals_by_currency, sell_totals_by_currency, net_totals_by_currency }`

## 4. Architecture & ADR Link

- **Backend**: `apps/web/functions/lib/mcp/investYearStats.ts`
- **Frontend**: `apps/web/src/shared/lib/useYearStatsQuery.ts`, `apps/web/src/features/month-report/hooks/useMonthReportWorkspace.ts`, `apps/web/src/features/month-report/lib/personalInvestMonthStats.ts`, `apps/web/src/features/month-report/ui/InvestmentStatsTable.tsx`, `apps/web/src/features/month-report/ui/MobileInvestCards.tsx`
- **ADR**: [docs/adr/123-invest-month-net-flow.md](../docs/adr/123-invest-month-net-flow.md)
