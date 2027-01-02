# ADR 174: Shared Portfolio Holdings (Option 1A — Independent Holdings Tab & Forward-Compatible Trade Ledger)

**Date**: 2027-01-02  
**Status**: Accepted

## Context

Shared portfolio books (`portfolio_books`) previously tracked only per-person capital and realized/manual PnL events (`portfolio_capital_events`) in a spreadsheet style. Collaborators pooling funds into joint stocks, ETFs, or mutual funds had no way to record actual instruments, moving-average cost basis, trade history, or live market/fund valuations inside the shared book without either mixing them into personal portfolios or breaking the existing per-member capital equity model (`sharedMemberEquityTwd`).

## Decision

1. **Adopt Option 1A — Independent Holdings Tab with Forward-Compatible Trade Ledger**:
   - Add three book-scoped D1 tables (`portfolio_instruments`, `portfolio_positions`, `portfolio_trades`) stored under the book owner's `user_id` with composite PK `(user_id, id)` and LWW `updated_at` / `is_deleted`, mirroring `portfolio_capital_events`.
   - Keep holdings and trades strictly isolated from `portfolio_capital_events`, personal `fundingLocations`, personal `transactions`, personal net worth (`sharedEquity.ts`), and retirement calculations — zero double-counting and zero automatic mutation of member equity.
   - Persist complete chronological trade records (`buy`, `sell`, `dividend` with `date`, `quantity`, `unit_price`, `amount`, `fee`, `realized_pnl`, `currency`, `note`) so future Phase 2 linking (e.g., one-click allocation of realized gains/dividends to member `pnl`, or NAV-unit share accounting) can be added without re-entering or migrating historical trades.
2. **Reuse Existing Sync Pipeline, Shared Read Model & Price Sync Stack**:
   - Add `portfolioInstruments`, `portfolioPositions`, and `portfolioTrades` to `LEDGER_CHANGE_KEYS` (both `#fn/syncScope` and `@/shared/sync/syncScope` parity mirror), `collectLedgerChanges`, `syncInvalidate`, `syncPush/portfolio.ts` (`pushPortfolioChild`), `GET /api/sync`, and `syncInvalidateProbes.ts`.
   - Expose `GET /api/portfolio-books/:bookId/holdings` backed by `#fn/sharedReads` (`listSharedPortfolioHoldings`) and `useMergedPortfolioHoldings` in React Query (invalidated on `portfolio` WS dirty signal).
   - Reuse `/api/fund-nav`, `market_price_cache`, `fundNavSync.ts`, and `syncInstrumentsNav` (`tw_stock`, `us_stock`, `sitca_fund`, `tdcc_fund`), guarding automatic stale-price refresh strictly behind `canEdit`.
3. **Pure Moving-Average Replay & Strict FSD Isolation**:
   - Implement `replayPortfolioBookTrades` (chronological order with same-day tie-breaking `buy < sell < dividend` before `updated_at` / `id`), duplicate `(symbol, currency)` checks, currency lock when active trades exist, and soft-delete tombstone positions in `@/shared/model/finance/`.
   - Keep all UI inside `@/features/manage-portfolio-books/ui/` using `@/shared/ui/*`, `formatMoney`, and 4-locale `portfolioBooks.json` (`zh-TW`, `en`, `ja`, `ko`), with zero cross-feature imports to `@/features/portfolio-actions`.

## Consequences

- **Positive**: Collaborators gain full Stock/ETF/Fund tracking and automatic market/fund price sync inside shared books with zero impact on personal tanks, net worth, or retirement; future capital-account linking is structurally ready; FSD boundaries and 4-locale parity remain clean.
- **Negative**: Realized gains and dividends from trades are not yet automatically split into `portfolio_capital_events` (intentionally deferred to Phase 2).
