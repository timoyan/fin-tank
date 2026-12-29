# 101 Personal invest／loan／schedule read APIs (P2)

Living spec for AI context. ADR: [docs/adr/101-personal-invest-loan-api.md](../docs/adr/101-personal-invest-loan-api.md)

## Overview & Requirements

Authenticated personal GETs for remaining sync-merge personal domains; client loads via TanStack Query + LWW store overlay. Writes unchanged (store → sync push → invalidate). Sync merge of these keys remains until P4／slim pull.

| ID | Requirement |
|----|-------------|
| FR-001…005 | Authenticated reads for instruments, positions, loans+rate periods, schedules, bank bill payments |
| FR-006…009 | Primary invest／loans／schedule／bank-bill list surfaces use the unified personal-read path |
| FR-010…012 | Post-sync refresh; last-good on refetch／error |
| FR-013…014 | Writes + sync merge of these keys unchanged |
| FR-015 | No shared list APIs; no invest slim pull in this feature |
| FR-016…017 | Equivalent loading／error copy; keys under `["personal"]` invalidate prefix |

**Out of scope**: shared ledger／portfolio list APIs (P3); invest slim pull; TankSummary／month-report／pay-dialog derived slices (MAY stay store); native／Expo.

## Data Model

No D1 schema change. Sync-shaped envelopes:

| Route | Envelope | Tables |
|-------|----------|--------|
| `GET /api/instruments` | `{ instruments }` | `instruments` |
| `GET /api/positions` | `{ positions }` | `positions` |
| `GET /api/loans` | `{ loans, loanRatePeriods }` | `loans`, `loan_rate_periods` |
| `GET /api/schedules` | `{ schedules }` | `schedules` |
| `GET /api/bank-bill-payments` | `{ bankBillPayments }` | `bank_bill_payments` |

Soft-deleted rows included (`is_deleted`). Client overlay: `mergeLwwRows(server, store)` per array.

Query keys (all under `"personal"`):

```ts
queryKeys.personal.catalog.instruments      // ["personal","catalog","instruments"]
queryKeys.personal.catalog.positions
queryKeys.personal.catalog.loans
queryKeys.personal.catalog.schedules
queryKeys.personal.catalog.bankBillPayments // ["personal","catalog","bank-bill-payments"]
```

## API Contracts

Auth: session cookie; 401 if unauthenticated. Success bodies as above; row fields match `/api/sync` personal pull for the same keys.

Invalidate after personal／`all` sync settle (existing):

```ts
queryClient.invalidateQueries({ queryKey: ["personal"] });
```

`ledgers`-only sync does not invalidate these queries.

## Architecture & ADR Link

- **Server**: `apps/web/functions/api/{instruments,positions,loans,schedules,bank-bill-payments}.ts` + `#fn/personalDomain`
- **Client**: `usePersonalDomainQuery` facades; keys in `shared/api/queryKeys.ts`
- **Call sites**: `usePersonalPortfolioWorkspace`, `LoansPanel`, `ScheduleWorkspace`／`ScheduleRulesPanel`, `PersonalLayout` (bill history props)
- **Gate**: `useCatalogSessionEnabled` (session + `personalReadsGate`)
- Details／trade-offs: ADR 101
