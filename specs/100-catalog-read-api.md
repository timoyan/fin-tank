# 100 Personal catalog read APIs (P1)

Living spec for AI context. ADR: [docs/adr/100-catalog-read-api.md](../docs/adr/100-catalog-read-api.md)

## Overview & Requirements

Authenticated personal catalog GETs for banks, funding (materialized balance), category groups／categories, and tank-types. Client uses TanStack Query + LWW store overlay. Writes unchanged; sync merge of catalog keys remains until P4.

| ID | Requirement |
|----|-------------|
| FR-001…003 | Authenticated reads for banks+funding, groups+categories, tank-types |
| FR-004…006 | Tank／account summary, account settings, category／group mgmt, tank-type mgmt use unified personal-read path |
| FR-007…009 | Post-sync refresh; last-good on refetch／error |
| FR-010…011 | Writes + sync merge of catalog keys unchanged |
| FR-012 | No invest／loan／schedule／shared list APIs in this feature |
| FR-013 | Equivalent loading／error copy |

**Out of scope**: invest／loan／schedule／shared APIs; stopping sync merge; native／Expo; incidental pickers (MAY stay store).

## Data Model

No D1 schema change. Sync-shaped envelopes:

| Route | Envelope | Notes |
|-------|----------|--------|
| `GET /api/banks` | `{ banks }` | Soft-deletes included |
| `GET /api/funding` | `{ fundingLocations }` | Materialized `balance` (089); no ledger recompute |
| `GET /api/categories` | `{ groups, categories }` | One request, two statements |
| `GET /api/tank-types` | `{ tankTypes }` | Persisted rows only; defaults merged client-side |

Query keys:

```ts
queryKeys.personal.catalog.all         // ["personal","catalog"]
queryKeys.personal.catalog.banks
queryKeys.personal.catalog.funding
queryKeys.personal.catalog.categories
queryKeys.personal.catalog.tankTypes   // ["personal","catalog","tank-types"]
```

Overlay: `mergeLwwRows(server, store)` — server wins only when `server.updated_at > local.updated_at`.

## API Contracts

Auth: session cookie; 401 if unauthenticated. Field lists match `/api/sync` personal pull for the same keys. Soft-deleted rows included (`is_deleted: 1`). No write methods on these routes.

Invalidate after personal／`all` sync settle:

```ts
queryClient.invalidateQueries({ queryKey: ["personal"] });
```

## Architecture & ADR Link

- **Server**: `functions/api/{banks,funding,categories,tank-types}.ts` + `#fn/personalCatalog`
- **Client**: `usePersonalCatalogQuery`／`useMerged*`；`mergeLwwRows.ts`；keys in `queryKeys.ts`
- **Call sites**: `TankSummary`, `FundingManager`／`BanksPanel`／`OtherFundingPanel`, `CategoryGroupsPanel`, `TankTypeManager`
- **Gate**: session + `personalReadsGate` (`useCatalogSessionEnabled`)
- Details／trade-offs: ADR 100
