# ADR 056: share-investment-all-holdings

**Date**: 2026-09-27
**Status**: Accepted

## Context

Expand the dashboard「進行中共享投資」row projection so each active shared book shows **every capital party's holdings** plus a **book 總額**, with **original book currency first and TWD equivalent second** when the book is non-TWD. Extend `listActiveSharedBooksForDashboard` / `DashboardSharedBookRow` in `portfolioBooks.ts` and update `DashboardWorkspace` rendering; keep membership / status / limit filters unchanged. Cover with unit tests on the selector and dashboard assertions for the new copy.

## Decision

1. **Extend dashboard row projection (not share-workspace)** — Change only `listActiveSharedBooksForDashboard` / `DashboardSharedBookRow` and the「進行中共享投資」UI in `DashboardWorkspace`. Leave `PortfolioCapitalPanel` and share-workspace detail as-is.

2. **Party set = `getBookPartyCapitalViews` output** — 「所有人」= every party returned by `getBookPartyCapitalViews` for that book (login members + guest participants with capital meta, including zero equity).

3. **Dual-currency display driven by book.currency** — If `book.currency === "TWD"`, show TWD only. Otherwise show `formatMoney(equity, bookCurrency)` then TWD equivalent. Book currency is the single「原幣別」(USD vs TWD as today).

4. **Explicit TWD availability when FX missing** — Projection exposes `equityTwd: number | null` (or equivalent flag). When non-TWD and rate missing/0, keep original amount and mark TWD unavailable for UI (e.g. `—` /「台幣暫無」) instead of silently returning the raw foreign amount as if it were TWD (`amountToTwd` today).

5. **Keep `myEquityTwd` consumers separate** — Net-worth / `getMySharedBooksEquityTwd` stay「本人 only」. Dashboard row type may drop sole reliance on `myEquityTwd` in favor of `parties[]` + `total*`; update dashboard tests accordingly. Do not change personal net-worth formula in this feature.

6. **Structure** — Pure projection change in `shared/model/finance` plus presentation in existing `DashboardWorkspace` widget; no new feature slice required.

## Consequences

- **Positive**: Change only `listActiveSharedBooksForDashboard` / `DashboardSharedBookRow` and the「進行中共享投資」UI in `DashboardWorkspace`. Leave `PortfolioCapitalPanel` and share-workspace detail as-is.
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
