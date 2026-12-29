# ADR 123: Personal investment monthly buy/sell proceeds and net flow stats

**Date**: 2026-11-15  
**Status**: Accepted  

## Context

Previously, the Month Report「投資」tab (`GET /api/stats/invest-year` and `InvestmentStatsTable` / `MobileInvestCards`) only queried and aggregated `kind = 'buy'` transactions (`month_spend_twd`). When a user sold an existing holding (`kind = 'sell'`) and reinvested the proceeds into another instrument, the report only showed the buy spend without the sell proceeds, making portfolio rotation look like fresh cash outlay and hiding sell-only months/instruments entirely.

## Decision

1. **Include both `buy` and `sell` in `GET /api/stats/invest-year` (`#fn/mcp/investYearStats`)**:
   - Query `t.kind IN ('buy', 'sell')` (excluding soft-deleted transactions, positions, and instruments; dividends, fees, and realized P&L remain in the cashflow report's `投資` category group).
   - Measure sell flow using actual cash proceeds (`kind = 'sell'` transaction `amount` returned to the funding tank).
   - For each instrument row (`InvestBuySpendRow`), return `month_buy_twd` (and backward-compatible alias `month_spend_twd`), `month_sell_twd`, and `month_net_twd` (`buy - sell` via `currency.js`). Include any instrument with `buy > 0` or `sell > 0` in the year.
   - Return per-currency native monthly totals for buy (`totals_by_currency`), sell (`sell_totals_by_currency`), and net investment (`net_totals_by_currency`).
2. **Desktop & Mobile UI presentation (`InvestmentStatsTable` & `MobileInvestCards`)**:
   - Each `instrument × month` cell and mobile card displays net investment (`buy - sell`) as the primary figure (`> 0` rose `var(--ft-danger-rose)` for net cash invested, `< 0` green `var(--ft-success)` for net cash returned from sales) with a secondary buy/sell breakdown label when sales occur.
   - Desktop table footer and mobile monthly summary card display `總買入`, `總賣出`, and `淨投入` per currency.

## Consequences

- **Positive**: Portfolio rotation and partial/full liquidations are visible per instrument and per month; net cash invested (`買入 - 賣出`) accurately reflects whether new money entered the portfolio.
- **Negative**: Desktop footer renders 3 sticky summary rows per active currency (`總買入`, `總賣出`, `淨投入`).
