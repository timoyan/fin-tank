# 116 Merged read query factory

Living spec for AI context. ADR: [docs/adr/116-merged-read-query.md](../docs/adr/116-merged-read-query.md)

## Overview & Requirements

DRY simple RQ + store LWW overlays via `useMergedReadQuery`／`useMergedReadRows`. Rename `mergeCatalogRows` → `mergeLwwRows`. Behavior freeze: same keys, HTTP, LWW rules, public export paths.

| ID | Requirement |
|----|-------------|
| FR-001 | Factory wraps query snapshot + store → `mergeLwwRows` |
| FR-002 | Simple personal／shared list `useMerged*` use factory; export names／paths unchanged |
| FR-003 | No queryKey／HTTP／merge／gate semantic change |
| FR-004 | Dual-overlay category catalog result unchanged |
| FR-005 | Scoped／batch／roster／loans／position-tx may stay specialized |
| FR-006 | New simple merges MUST use the factory |
| FR-007 | No sync／WS／D1／sharing-UI change |
| FR-008 | Existing merge tests stay green |

**Success**: Tests green（SC-001）; zero call-site import churn（SC-002）; less merge boilerplate（SC-003）; health next-cut accurate（SC-004）.

**Out of scope**: Sharing converge; tx workspace slim; sync rhythm rewrite; batch factoryization.

## Data Model

No D1／schema change. Rows need `id` + `updated_at`; tombstones via existing fields. Store overlay remains caller-supplied.

## API Contracts

Internal (`@/shared/lib/useMergedReadQuery`):

- `useMergedReadRows(query, store)` → `{ value, loading, error }`
- `useMergedReadQuery(useQueryHook, store, enabled?)` → same

Pure merge: `mergeLwwRows(server, store)` in `@/shared/lib/mergeLwwRows`.

Public facades unchanged (`useMergedBanks`, `useMergedSharedLedgers`, …). No new HTTP routes.

## Architecture & ADR Link

```text
apps/web/src/shared/lib/
├── useMergedReadQuery.ts       # factory
├── useMergedReadQuery.test.ts
├── mergeLwwRows.ts             # LWW (was personalCatalogMerge)
├── mergeLwwRows.test.ts
├── usePersonalCatalogQuery.ts  # simple merges → factory; category dual stays local
├── usePersonalDomainQuery.ts   # simple merges → factory; loans dual stays local
└── sharedRead/
    ├── useSharedLedgersRead.ts     # list → factory; scoped stays local
    └── useSharedPortfolioRead.ts   # list → factory; scoped／batch stay local
```

Full decision record: [docs/adr/116-merged-read-query.md](../docs/adr/116-merged-read-query.md).
