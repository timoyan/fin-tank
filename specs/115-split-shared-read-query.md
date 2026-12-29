# 115 Split shared read query modules

Living spec for AI context. ADR: [docs/adr/115-split-shared-read-query.md](../docs/adr/115-split-shared-read-query.md)

## Overview & Requirements

Mechanically split the shared-read hook surface into domain modules under `shared/lib/sharedRead/`. Keep `@/shared/lib/useSharedReadQuery` as a compatibility barrel. Behavior freeze: same RQ keys, HTTP paths, LWW merge, batch caps, empty-array identity.

| ID | Requirement |
|----|-------------|
| FR-001 | Preserve observable behavior of every public shared-read export |
| FR-002 | Ledger／portfolio／expense／roster reads live in separate modules |
| FR-003 | `@/shared/lib/useSharedReadQuery` keeps exporting the same symbols |
| FR-004 | No HTTP／queryKey／sync invalidate／store-write changes |
| FR-005 | No merge／LWW／batch-cap／EMPTY_* identity changes |
| FR-006 | Existing shared-read tests stay green via barrel |
| FR-007 | Exclude merge-factory DRY、sharing UI converge、native home、Panda |

**Success**: Tests green（SC-001）; zero call-site import churn（SC-002）; barrel-only entry（SC-003）; freeze（SC-004）; health next-cut accurate（SC-005）.

**Out of scope**: `useMerged*` factory; sharing invite／Members UI; tx-list slim; sync watermark／WS.

## Data Model

No D1／schema change. Client entities still from `@/shared/model/finance/types`, mapped in `sharedRead/mapSharedRows`:

| Entity | Module |
|--------|--------|
| `Ledger`／`LedgerCategory` | ledgers |
| `PortfolioBook`／`PortfolioCapitalEvent` | portfolio |
| `LedgerExpense` | expenses |
| Members／participants (ledger＋portfolio) | rosters |

Store overlay inputs remain caller-supplied `storeRows` — no new persist fields.

## API Contracts

Public barrel exports (frozen):

- Gate: `useSharedReadsEnabled`
- Ledgers: `useSharedLedgersQuery`, `useSharedLedgerCategoriesQuery`, `useMergedSharedLedgers`, `useMergedLedgerCategories`
- Portfolio: `useSharedPortfolioBooksQuery`, `useSharedBookCapitalEventsQuery`, `useMergedSharedPortfolioBooks`, `useMergedBookCapitalEvents`, `useMergedCapitalEventsForBooks`
- Expenses: `SharedExpensesQueryResult`, `MergedLedgerExpensesResult`, `useSharedLedgerExpensesQuery`, `useMergedLedgerExpenses`, `MAX_LEDGER_EXPENSE_BATCH`, `useMergedLedgerExpensesForLedgers`
- Rosters: member／participant query＋merge＋batch hooks, `MAX_MEMBER_ROSTER_BATCH`

No new HTTP routes.

## Architecture & ADR Link

```text
apps/web/src/shared/lib/
├── useSharedReadQuery.ts          # barrel
├── useSharedReadQuery.test.tsx
└── sharedRead/
    ├── mapSharedRows.ts
    ├── useSharedReadsGate.ts
    ├── useSharedLedgersRead.ts
    ├── useSharedPortfolioRead.ts
    ├── useSharedExpensesRead.ts
    └── useSharedRostersRead.ts
```

Full decision record: [docs/adr/115-split-shared-read-query.md](../docs/adr/115-split-shared-read-query.md).
