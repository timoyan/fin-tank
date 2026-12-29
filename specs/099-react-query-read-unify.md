# 099 Unify personal read fetches (P0)

Living spec for AI context. ADR: [docs/adr/099-react-query-read-unify.md](../docs/adr/099-react-query-read-unify.md)

## Overview & Requirements

Migrate existing personal projection GETs onto TanStack Query with shared `queryKeys` and invalidate-after-sync. No new backend endpoints; catalog／shared list reads stay on Zustand sync merge until later phases.

| ID | Requirement |
|----|-------------|
| FR-001 | Dashboard month cashflow／recent／net-worth via unified personal-read path (same endpoints) |
| FR-002 | Transaction list + tank monthly details via same path (`transactions`, incl. tank-month `exclude_buy_sell`) |
| FR-003 | Month-report year／invest-year／spend calendar via same path |
| FR-004 | After personal／`all` sync settle, refresh in-scope personal-read queries (no full reload) |
| FR-005 | Refetch keeps last-good until new data (or error without clearing) |
| FR-006 | Failure after success retains last-good + exposes error to UI |
| FR-007 | Single shared query-key convention for all P0 domains |
| FR-008 | No backend HTTP contract changes |
| FR-009 | Do not migrate catalog／shared list reads off sync merge |
| FR-010 | Loading／error copy remains equivalent |

**Out of scope**: catalog APIs (P1), invalidate-only sync pull (P4), rates key rename, native/Expo, RQ persist.

## Data Model

No D1／Zustand schema changes. Client cache identity only:

| Domain | Key shape | Params |
|--------|-----------|--------|
| transactions list | `["personal","transactions","list", filters…]` | from, to, categoryId?, fundingId?, excludeBuySell? |
| year stats | `["personal","stats","year", year]` | year |
| invest-year | `["personal","stats","invest-year", year]` | year |
| calendar | `["personal","stats","calendar", yearMonth]` | YYYY-MM |
| recent | `["personal","stats","recent"]` | — |
| net-worth | `["personal","stats","net-worth"]` | — |

Invalidate prefix: `["personal"]`. Sync success `scope=personal|all` → invalidate; `ledgers` → no personal-read invalidate.

**QueryClient defaults** (`app/main.tsx`): `staleTime: Infinity`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false`. Personal reads stay cached across route remounts until that invalidate (or cold start with empty cache). Reconnect／focus refresh goes through `useClientSyncRhythm` sync → invalidate, not RQ’s built-in refetch.

## Contracts

Unchanged HTTP (document only):

| Client path | Method |
|-------------|--------|
| `transactions?…` | GET |
| `stats/year?year=` | GET |
| `stats/calendar?month=` | GET |
| `stats/invest-year?year=` | GET |
| `stats/recent` | GET |
| `stats/net-worth` | GET |

Client invalidate after sync mutation success when scope includes personal:

```ts
queryClient.invalidateQueries({ queryKey: ["personal"] });
```

## Architecture

- **Keys**: `apps/web/src/shared/api/queryKeys.ts`
- **Wrapper**: `apps/web/src/shared/lib/usePersonalGetQuery.ts` (`useQuery` + last-good／delayed loading)
- **Facades**: `useYearStatsQuery`／`useNetWorthQuery` → wrapper
- **Sync**: `apps/web/src/app/useClientSyncRhythm.ts` onSuccess invalidate
- **Defaults**: `app/main.tsx` QueryClient — cache-first until invalidate（見上）
- **Call sites**: dashboard workspace, transaction list, tank monthly details, month-report／calendar, TankSummary
- See ADR for trade-offs (list optimistic patch vs RQ; deferred P1／P4)
