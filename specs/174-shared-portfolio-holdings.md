# 174 Shared Portfolio Holdings (Stocks, ETFs, and Funds)

Living spec for AI context. ADR: [docs/adr/174-shared-portfolio-holdings.md](../docs/adr/174-shared-portfolio-holdings.md)

## 1. Overview & Requirements

Adds an independent **Holdings** tab (Option 1A) to Shared Portfolio Books alongside Capital and Members so collaborators can track Stocks, ETFs, and Funds (`TWD` / `USD`), record chronological buy/sell/dividend trades, and sync market/fund prices while keeping personal tanks, personal transactions, member capital equity, net worth, and retirement calculations strictly untouched.

| ID | Requirement |
|----|-------------|
| FR-001–003 | Dedicated Holdings tab on desktop & mobile; Owner/Editor CRUD for instruments (`symbol`, `name`, `currency`, `asset_class`); reject duplicate active `(symbol, currency)` per book; lock currency change when active trades exist. |
| FR-004–005 | Filter holdings by asset class (`All`, `Stock`, `ETF`, `Fund`); display native + book-currency valuations via `formatMoney`; book-level summary bar (market value, total cost, unrealized/realized P&L, dividends, optional uninvested cash reference). |
| FR-006–009 | Record, edit, and delete `buy`, `sell`, and `dividend` trades; chronological moving-average replay (`buy < sell < dividend` same-day tie-breaker) computing `realized_pnl` on sells and rejecting any oversell / negative position at any point in history. |
| FR-010–011 | Strict isolation: zero writes to personal `fundingLocations`, `transactions`, or `portfolioCapitalEvents`; personal net worth (`sharedEquity.ts`) and retirement continue to count only member capital equity (no double-counting). |
| FR-012–013 | Manual price updates + bind/unbind `tw_stock`, `us_stock`, `sitca_fund`, `tdcc_fund`; on-demand sync and automatic stale-price refresh on open (guarded by `canEdit` so viewers/closed/paused books never write). |
| FR-014–017 | Role-based authz (`owner`/`editor` write, `viewer` read-only, closed/paused read-only); LWW sync + WS dirty invalidation; forward-compatible full trade fields for future Phase 2 capital-account linking; 4-locale i18n (`zh-TW`, `en`, `ja`, `ko`). |

## 2. Data Model

Migration: `sql/migrate_portfolio_holdings_174.sql` (also in `sql/schema.sql` & `sql/schema_reset.sql`). All tables store the book owner's `user_id` with composite PK `(user_id, id)`, LWW `updated_at`, and `is_deleted`.

- **`portfolio_instruments`**: `book_id`, `symbol`, `name`, `currency`, `asset_class`, `last_price`, `last_price_at`, paired `(data_source_provider, data_source_code)`, `last_synced_nav_date`.
- **`portfolio_positions`**: `book_id`, `instrument_id`, `quantity`, `cost_basis` (soft-deleted tombstone upserted on instrument delete).
- **`portfolio_trades`**: `book_id`, `instrument_id`, `kind` (`buy | sell | dividend`), `date`, `quantity`, `unit_price`, `amount`, `fee`, `realized_pnl`, `currency`, `note`, `created_by`.

## 3. API & Sync Contracts

- **`GET /api/portfolio-books/:bookId/holdings`**: Session + book membership authz (`requirePortfolioBookMember`; 403 non-member, 404 missing). Returns `{ instruments, positions, trades }`.
- **Sync (`LEDGER_CHANGE_KEYS`)**: `portfolioInstruments`, `portfolioPositions`, `portfolioTrades` added to `#fn/syncScope`, `@/shared/sync/syncScope`, `collectLedgerChanges`, `syncInvalidate` (`portfolio` domain), `syncPush/portfolio.ts` (`pushPortfolioChild` with `last_price >= 0`, paired provider/code, `dividend amount >= 0` clamping), `GET /api/sync`, and `syncInvalidateProbes.ts`.
- **Price Sync**: Reuses `GET /api/fund-nav` + `market_price_cache` + `@/shared/sync/fundNavAutoSync.ts` (`syncInstrumentsNav`).

## 4. Architecture & ADR Link

- **Pure Domain & Store**: `@/shared/model/finance/portfolioBookHoldings.ts` (`replayPortfolioBookTrades`, `getBookPositionViews`, `getBookHoldingsSummary`) + `@/shared/model/finance/financeActions/portfolioBookHoldings.ts` composed in the single Zustand store.
- **Shared Reads**: `useMergedPortfolioHoldings` in `@/shared/lib/useSharedReadQuery.ts` (RQ server truth + optimistic store overlay).
- **UI**: `@/features/manage-portfolio-books/ui/` (`PortfolioBookDetailTabs`, `PortfolioBooksDrawer`, `PortfolioHoldingsPanel`, `PortfolioHoldingsRow`, `PortfolioHoldingsDialogs`, `PortfolioHoldingDetailDialog`, `usePortfolioBookHoldingsWorkspace`) with zero cross-feature imports to `portfolio-actions`.
- See [ADR 174](../docs/adr/174-shared-portfolio-holdings.md).
