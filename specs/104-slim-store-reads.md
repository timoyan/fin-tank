# 104 Slim store-primary reads (post-P4)

Living spec for AI context. ADR: [docs/adr/104-slim-store-reads.md](../docs/adr/104-slim-store-reads.md)

## Overview & Requirements

After invalidate-only sync, UI that still treated Zustand arrays as the sole catalog／shared read truth remaps to existing `useMerged*` hooks (LWW overlay). No new REST writes, no sync push／schema change. Multi-ledger expense strip／list uses `useMergedLedgerExpensesForLedgers` capped at 5.

| ID | Requirement |
|----|-------------|
| FR-001 | Bill-pay／PersonalLayout／history → merged banks／funding／billPayments |
| FR-002 | Personal portfolio／position detail → merged banks／funding／categories／instruments／positions |
| FR-003 | Schedule create invest → merged instruments |
| FR-004 | Transaction compose → merged tankTypes／billPayments |
| FR-005 | Tank form／manager → merged tankTypes／funding／billPayments |
| FR-006 | Month report → merged categories／groups／banks／billPayments |
| FR-007 | Tank monthly details → merged funding |
| FR-008 | TankSummary bill badges → merged billPayments |
| FR-009 | Dashboard／LedgerBooksPanel totals → batched merged ledger expenses ≤5 |
| FR-010 | Ledger expense form → merged ledger categories |
| FR-011 | Member panels／closed ledgers → merged shared ledgers／books |
| FR-012 | Optimistic store rows still win LWW overlay |
| FR-013 | No new write APIs／push／schema changes |
| FR-014 | No members GET／invest slim／RQ persist in this feature |

**Success**: Empty store＋settled GETs still show server-backed picker／totals (SC-001／002); related tests＋picker／ledger-totals coverage (SC-003); FSD／push／LWW unchanged (SC-004／005).

**Out of scope**: `ledgerMembers`／`portfolioMembers` dedicated list APIs; invest residual slim-pull; React Query persistence of `fin_tank_state`.

## Data Model

No D1／sync schema changes.

| Role | Source |
|------|--------|
| Server truth | Existing personal／shared GET APIs via TanStack Query |
| Overlay | Zustand entity arrays (`mergeLwwRows` LWW) |
| Gate | `personalReadsGate`／`useSharedReadsEnabled` |

**Entities remapped (read only):** banks, fundingLocations, categories／groups, tankTypes, instruments, positions, bankBillPayments, ledgers, ledgerExpenses, ledgerCategories, portfolioBooks.

## API Contracts

Client-only remapping. No HTTP contract changes. Helper:

`useMergedLedgerExpensesForLedgers(store, ledgerIds[], enabled)` — per-ledger key equals `useMergedLedgerExpenses`; `useQueries`＋`combine`＋memo merge; cap ≤5.

Inventory of surfaces → hooks: see ADR Consequences／historical `contracts/merge-remap.md` (folded here).

| Priority | Surface | Hooks |
|----------|---------|-------|
| P1 | BankBillPayDialog／PersonalLayout／BankBillHistoryDialog | banks／funding／billPayments |
| P1 | usePersonalPortfolioWorkspace／PositionDetailDialog／ScheduleCreateForm | banks／funding／categories／instruments／positions |
| P2 | useTransactionListWorkspace／month／TankMonthlyDetails／TankSummary | tankTypes／funding／category／billPayments |
| P2 | useDashboardWorkspace／LedgerBooksPanel／expense form／member shells／ClosedLedgersSettings | batch expenses≤5／ledger categories／shared ledgers／books |

## Architecture & ADR Link

- Reuse merge hooks; do not add bootstrap catalog endpoints.
- Cap parallel ledger expense queries at 5 (same spirit as capital-events book strip).
- Gates: `usePersonalReadsEnabled`／`useSharedReadsEnabled(user!=null)`.

Full decision record: [docs/adr/104-slim-store-reads.md](../docs/adr/104-slim-store-reads.md). Roadmap notes: [docs/react-query-read-model.md](../docs/react-query-read-model.md) §104.
