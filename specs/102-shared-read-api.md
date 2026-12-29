# 102 Shared ledger／portfolio read APIs (P3)

Living spec for AI context. ADR: [docs/adr/102-shared-read-api.md](../docs/adr/102-shared-read-api.md)

## Overview & Requirements

Authenticated shared-domain GETs for ledgers, per-ledger expenses (cursor), ledger categories, portfolio books, and per-book capital events. Client uses TanStack Query with a `["shared"]` key family and LWW store overlay. Writes unchanged; sync merge of shared keys remains until P4. `ledger_dirty`／poll／`ledgers` settle invalidate shared queries; personal-only settle does not.

| ID | Requirement |
|----|-------------|
| FR-001…005 | Authenticated reads for ledgers, expenses (cursor), categories, books, capital events |
| FR-006…008 | `/share` primary lists + dashboard active-shared strip use unified shared-read path |
| FR-009…011 | Ledgers／`all` settle refresh; last-good on refetch／error |
| FR-012…013 | Writes + sync merge of shared keys unchanged |
| FR-014 | No members／invites／receipts redesign; no invest slim; no personal GET contract changes |
| FR-015…017 | Equivalent copy; one shared invalidate vocabulary; expense auth via membership |

**Out of scope**: stopping sync merge (P4); `portfolio_dirty`; invest slim; personal API changes; native／Expo; dedicated member-list GETs.

## Data Model

No D1 schema change. Sync-shaped envelopes:

| Route | Envelope | Notes |
|-------|----------|--------|
| `GET /api/ledgers` | `{ ledgers }` | Accessible ids; soft-deletes included |
| `GET /api/ledgers/:id/expenses` | `{ expenses, nextCursor? }` | Keyset `(date DESC, id DESC)`; limit default 100, max 200 |
| `GET /api/ledgers/:id/categories` | `{ ledgerCategories }` | Membership viewer+ |
| `GET /api/portfolio-books` | `{ portfolioBooks }` | Accessible ids |
| `GET /api/portfolio-books/:id/capital-events` | `{ portfolioCapitalEvents }` | Membership viewer+ |

Query keys (first segment `"shared"`):

```ts
queryKeys.shared.all
queryKeys.shared.ledgers.list
queryKeys.shared.ledgers.expenses(ledgerId)
queryKeys.shared.ledgers.categories(ledgerId)
queryKeys.shared.portfolio.books
queryKeys.shared.portfolio.capitalEvents(bookId)
```

Overlay: `mergeLwwRows` after filtering server **and** store rows to the container id.

## API Contracts

Auth: session cookie; 401 if unauthenticated. Container routes: 403／404 via existing membership helpers. Malformed expense `cursor` → 400. Soft-deleted rows included.

Invalidate after sync settle:

| Sync scope | Invalidates |
|------------|-------------|
| `personal` | `["personal"]` only |
| `ledgers` | `["shared"]` only |
| `all` | both |
| First settle of session | neither (opens reads gate only) |

## Architecture & ADR Link

- **Server**: `functions/api/ledgers/**` + `functions/api/portfolio-books/**` GETs + `#fn/sharedReads`
- **Client**: `useSharedReadQuery`；`queryKeys.shared`；`useClientSyncRhythm` dual invalidate
- **Call sites**: manage-ledgers, manage-portfolio-books, dashboard active-shared
- Details／trade-offs: ADR 102
