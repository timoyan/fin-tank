# ADR 101: Personal invest／loan／schedule read APIs (P2)

**Date**: 2026-09-24  
**Status**: Accepted  

## Context

After P0（099）and P1（100）, personal instruments／positions／loans／loan rate periods／schedules／bank bill payments were still read only through `/api/sync` merge into Zustand. That blocked treating dedicated GETs as the read truth for those surfaces and delayed invest slim pull.

## Decision

1. **Five authenticated GETs** — `/api/instruments`, `/api/positions`, `/api/loans` (`{ loans, loanRatePeriods }`), `/api/schedules`, `/api/bank-bill-payments`. Row shapes match personal sync pull (including soft-delete tombstones). Helpers in `#fn/personalDomain`.
2. **Query keys under `queryKeys.personal.catalog.*`** — same `"personal"` prefix so existing sync settle `invalidateQueries({ queryKey: ["personal"] })` refreshes them (FR-017).
3. **Facades** — `usePersonalDomainQuery` over `usePersonalGetQuery` + `mergeLwwRows` LWW overlay; `enabled` via `useCatalogSessionEnabled` (session + personalReadsGate).
4. **Primary call sites** — personal portfolio workspace, LoansPanel, ScheduleWorkspace／ScheduleRulesPanel, PersonalLayout → BankBillHistoryDialog. Writes stay store → sync push. Sync merge of these keys stays enabled (no invest slim／shared list APIs in this phase).
5. **Deferred secondaries** — TankSummary／month-report／pay-dialog derived bill／invest slices may keep store selectors until a later pass (research §4).

## Consequences

- **Positive**: Invest／loan／schedule／bill history lists share the P0／P1 read-model path; last-good／error UX reused; no D1 migration.
- **Negative**: Dual path continues (API + sync merge) until P4; some derived surfaces still store-backed.
- **Follow-ups**: P3 shared ledger／portfolio reads; optional TankSummary／bill secondary migration; invest slim pull after reads stay stable.
