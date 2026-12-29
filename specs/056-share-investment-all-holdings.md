# 056 share-investment-all-holdings

Living spec for AI context. ADR: [docs/adr/056-share-investment-all-holdings.md](../docs/adr/056-share-investment-all-holdings.md)

## Overview & Requirements

Expand the dashboard「進行中共享投資」row projection so each active shared book shows **every capital party's holdings** plus a **book 總額**, with **original book currency first and TWD equivalent second** when the book is non-TWD. Extend `listActiveSharedBooksForDashboard` / `DashboardSharedBookRow` in `portfolioBooks.ts` and update `DashboardWorkspace` rendering; keep membership / status / limit filters unchanged. Cover with unit tests on the selector and dashboard assertions for the new copy.

| ID | Requirement |
|----|-------------|
| FR-001 | The dashboard「進行中共享投資」summary for each listed book MUST show holdings for every capital party on that book (members and guest participants with capital), not only the signed-in user's holdings. |
| FR-002 | Each party holding MUST be labeled with that party's display name (or the product's existing party label convention). |
| FR-003 | For books whose currency is not TWD, each party holding MUST display the original book-currency amount first, then the TWD equivalent. |
| FR-004 | For books whose currency is TWD, party holdings and totals MUST display TWD only (no redundant dual-currency pair). |
| FR-005 | Each listed book MUST show a 總額 equal to the sum of all parties' holdings on that book. |
| FR-006 | 總額 MUST use the same currency display rules as party holdings (dual for non-TWD; TWD-only for TWD books). |
| FR-007 | TWD equivalents MUST use the same FX conversion approach already used for shared-book equity elsewhere in the product (consistent rates and rounding behavior). |
| FR-008 | Existing visibility rules for which books appear in「進行中共享投資」(member-only, exclude deleted/closed, include zero-equity books, list limit) MUST remain unchanged unless this spec explicitly amends them. |
| FR-009 | The「共享投資 →」navigation and per-book deep link behavior MUST remain available. |

**Success**: SC-001 On a book with N capital parties (N ≥ 2), a member sees N labeled party holdings plus one 總額 in the「進行中共享投資」summary without opening the share workspace.; SC-002 For a non-TWD book, 100% of shown party holdings and the 總額 include both original currency and TWD equivalent (when conversion is available).; SC-003 For a TWD book, users never see a redundant original+TWD pair for the same amount.; SC-004 Spot-check of 總額 against the sum of displayed party holdings matches in both book currency and TWD (when dual) for at least three sample books (single-party, multi-party TWD, multi-party non-TWD).; SC-005 Users can still identify and open a book from the summary in one tap/click, same as today.

## Data Model

Client-side projection only — no new persisted tables or sync fields.
## DashboardSharedBookPartyHolding (new projection field)
| Field | Type | Notes |
|-------|------|--------|
| `key` | string | Stable party key (`m:{userId}` / `p:{participantId}`) |
| `label` | string | Display name from capital views |
| `equity` | number | Holdings in **book** currency (principal + pnl) |
| `equityTwd` | number \| null | TWD equivalent; `null` when book is non-TWD and FX unavailable; when book is TWD, equals `equity` |
## DashboardSharedBookRow (extended)
| Field | Type | Notes |
|-------|------|--------|
| `id` | string | Book id |
| `name` | string | Book display name |
| `currency` | CurrencyCode | Book currency (原幣別；與 `PortfolioBook.currency` 一致，非僅 TWD/USD) |
| `parties` | DashboardSharedBookPartyHolding[] | All capital parties; include zero equity |
| `totalEquity` | number | Sum of party `equity` in book currency |
| `totalEquityTwd` | number \| null | Sum of available TWD equivalents; `null` if any required conversion is unavailable (non-TWD + missing rate). For TWD books, equals `totalEquity`. |
### Removed / deprecated for this UI
- `myEquityTwd` on the dashboard row MAY be removed once UI/tests no longer read it. Personal aggregates continue to use `getMySharedBooksEquityTwd`.
## Relationships
```text
PortfolioBook (1)
  └── DashboardSharedBookRow (1 projected)
        ├── parties[*] ← PortfolioPartyCapitalView (N)

## API Contracts

### Contract: Dashboard shared book summary row

**Surface**: Dashboard「進行中共享投資」list item (client projection → UI).

**Producer**: `listActiveSharedBooksForDashboard` in `src/shared/model/finance/portfolioBooks.ts`

**Consumer**: `DashboardWorkspace` (`src/widgets/dashboard-workspace/ui/DashboardWorkspace.tsx`)

## Shape (logical)

```ts
type DashboardSharedBookPartyHolding = {
  key: string;
  label: string;
  equity: number;
  equityTwd: number | null;
};

type DashboardSharedBookRow = {
  id: string;
  name: string;
  currency: string; // CurrencyCode — book currency, not limited to TWD|USD
  parties: DashboardSharedBookPartyHolding[];
  totalEquity: number;
  totalEquityTwd: number | null;
};
```

## Display contract

| Book currency | Party / 總額 amount text |
|---------------|--------------------------|
| `TWD` | `{label} {formatMoney(equity, "TWD")}` ；總額同格式 |
| any other + TWD ok | `{label} {formatMoney(equity, ccy)}（{formatMoney(equityTwd, "TWD")}）` |
| any other + TWD null | `{label} {formatMoney(equity, ccy)}（台幣暫無）` or equivalent clear placeholder |

- Book title remains the left/primary label; amounts stack or wrap under/ beside without dropping the deep link.
- 總額 MUST be visually distinct from party lines (e.g. prefix `總額`).

## Non-goals

- Does not redefine personal net-worth shared-book equity.
- Does not alter share-workspace capital panel layout.

## Architecture & ADR Link

Pure projection change in `shared/model/finance` plus presentation in existing `DashboardWorkspace` widget; no new feature slice required.

Key decisions:
- **Extend dashboard row projection (not share-workspace)**: Change only `listActiveSharedBooksForDashboard` / `DashboardSharedBookRow` and the「進行中共享投資」UI in `DashboardWorkspace`. Leave `PortfolioCapitalPanel` and share-workspace detail as-is.
- **Party set = `getBookPartyCapitalViews` output**: 「所有人」= every party returned by `getBookPartyCapitalViews` for that book (login members + guest participants with capital meta, including zero equity).
- **Dual-currency display driven by book.currency**: If `book.currency === "TWD"`, show TWD only. Otherwise show `formatMoney(equity, bookCurrency)` then TWD equivalent. Book currency is the single「原幣別」(USD vs TWD as today).
- **Explicit TWD availability when FX missing**: Projection exposes `equityTwd: number | null` (or equivalent flag). When non-TWD and rate missing/0, keep original amount and mark TWD unavailable for UI (e.g. `—` /「台幣暫無」) instead of silently returning the raw foreign amount as if it were TWD (`amountToTwd` today).
- **Keep `myEquityTwd` consumers separate**: Net-worth / `getMySharedBooksEquityTwd` stay「本人 only」. Dashboard row type may drop sole reliance on `myEquityTwd` in favor of `parties[]` + `total*`; update dashboard tests accordingly. Do not change personal net-worth formula in this feature.

Full decision record: [docs/adr/056-share-investment-all-holdings.md](../docs/adr/056-share-investment-all-holdings.md).
