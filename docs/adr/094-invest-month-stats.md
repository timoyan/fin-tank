# ADR 094: Month-report personal invest stats from API

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

Month-report「投資」still built instrument×month buy spend and per-currency invest totals by scanning the full local `transactions` cache. That blocked the slim personal-tx-sync landing order after 090–093 moved list, year cashflow, Dashboard KPIs, and spend calendar off the full cash ledger. Year cashflow deliberately excludes buy/sell; calendar excludes invest kinds — neither can feed this tab.

## Decision

1. **`GET /api/stats/invest-year?year=YYYY`** — authenticated; returns `{ year, instruments[], totals_by_currency, sell_totals_by_currency, net_totals_by_currency }` for one calendar year.
2. **Aggregation** — buy/sell/net（123 擴充）：`kind IN ('buy', 'sell')`, join position→instrument, skip soft-deleted tx/position/instrument, TWD via `toTwd`（`month_buy_twd`、`month_sell_twd`、`month_net_twd`）；totals: native sums by currency×month（`totals_by_currency`、`sell_totals_by_currency`、`net_totals_by_currency`；不含配息／費用／已實現損益）。
3. **Client** — `useMonthReportWorkspace` loads via `useYearStatsQuery(..., "invest-year")` with reconcile identity `[transactions, instruments, positions]`; visible loading/error; last-good retained; no local full-ledger rebuild for the tab.
4. **Schedule / slim-pull strategy (doc only)** — catch-up keeps deterministic `occurrenceTxId`; invest kinds stay on personal sync pull until a later slim-pull feature; no `scheduleEngine` or sync protocol change this phase.

## Consequences

- **Positive**: Investment tab matches server truth without scanning local cash+invest ledger; one year request; aligns with 090–093 “API for read” path; landing-order phase 3 closed.
- **Negative**: Brief lag until sync+refetch after a write; Dashboard recent invest lists and position replay still local until later phases.
