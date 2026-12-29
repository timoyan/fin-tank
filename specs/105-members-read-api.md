# 105 Shared members／participants read API

Living spec for AI context. ADR: [docs/adr/105-members-read-api.md](../docs/adr/105-members-read-api.md)

## Overview & Requirements

Complete the post-P4 residual for shared collaboration rosters: ledger／portfolio **members and participants** are server-backed reads under `queryKeys.shared.*` with LWW store overlay, then the four entity arrays are **omitted from sync pull**. Expense party pickers、members panels、and dashboard／workspace party context leave store-as-sole-truth.

| ID | Requirement |
|----|-------------|
| FR-001 | Authenticated GET ledger members for accessible shared ledger |
| FR-002 | Authenticated GET ledger participants (incl. tombstones) |
| FR-003 | Authenticated GET portfolio book members |
| FR-004 | Authenticated GET portfolio book participants (incl. tombstones) |
| FR-005 | Expense／split party pickers → merged ledger members＋participants |
| FR-006 | Ledger／portfolio members panels → same merged vocabulary |
| FR-007 | Dashboard／workspace party context → same vocabulary (no third source) |
| FR-008 | Non-members MUST NOT receive container rosters via dedicated GET |
| FR-009 | Sync pull omits the four member／participant entity arrays |
| FR-010 | Settle／dirty refresh via existing shared invalidate (`ledgers`／`portfolio`) |
| FR-011 | Invite／role／guest writes stay on existing write APIs |
| FR-012 | Soft-deleted guests in GET for LWW; pickers exclude `is_deleted === 1` |
| FR-013 | No change to personal catalog／invest slim-pull scope |
| FR-014 | Expo／native UI remap out of scope |

**Success**: Cold empty-cache＋settled reads fill expense parties (SC-001) and members panels (SC-002); sync samples ship zero member／participant rows (SC-003); automated empty-cache party＋panel＋omit tests (SC-004); invite／role／guest writes unchanged (SC-005).

**Out of scope**: `portfolio_dirty`, invest slim, watermark, invite UX redesign, receipts, Expo remap.

## Data Model

No D1／sync schema migration.

| Entity | Identity | Soft-delete | Notes |
|--------|----------|-------------|-------|
| LedgerMember | `(ledger_id, user_id)` | No (hard delete) | `role`, `nickname`, `updated_at` |
| LedgerParticipant | `id` | `is_deleted` tombstone in GET | Active pickers filter deleted |
| PortfolioMember | `(book_id, user_id)` | No | Same shape as ledger member |
| PortfolioParticipant | `id` | Tombstone in GET | Same shape as ledger participant |

**Party roster** = members ∪ active guests for one container. Writes may still update Zustand overlay; pull no longer dumps these four keys.

## API Contracts

Auth: session. Caller must be `viewer+` on the container.

| Method | Path | 105 notes |
|--------|------|-----------|
| GET | `/api/ledgers/:ledgerId/members` | Unchanged semantics |
| GET | `/api/ledgers/:ledgerId/participants` | **Include** `is_deleted = 1` |
| GET | `/api/portfolio-books/:bookId/members` | Unchanged semantics |
| GET | `/api/portfolio-books/:bookId/participants` | **Include** tombstones |

`GET /api/sync?scope=ledgers|all`: `data.ledgerMembers`／`ledgerParticipants`／`portfolioMembers`／`portfolioParticipants` always `[]`.

**Query keys**: `queryKeys.shared.ledgers.members|participants(id)`, `queryKeys.shared.portfolio.members|participants(id)` — covered by existing settle invalidate prefixes under `shared.ledgers`／`shared.portfolio`.

**Client merge**:

| Entity | Merge |
|--------|--------|
| Members | `mergeMemberRosterRows` — composite `container:user_id`; server-authoritative presence on query success |
| Participants | `mergeLwwRows` on `id`＋tombstones |

**Primary remaps**: `useLedgerExpenseFormState`, `LedgerMembersPanel`, `PortfolioMembersPanel`, `useDashboardWorkspace`／batch hooks, related strips (`LedgerBooksPanel`, capital panel, drawer).

## Architecture & ADR Link

- Facades in `apps/web/src/shared/lib/useSharedReadQuery.ts`＋`memberRosterMerge.ts`; call sites in features／widgets.
- Batch helpers `useMerged*ForLedgers`／`ForBooks` capped at 5.
- Gate: `useSharedReadsEnabled(user!=null)`.
- Hard member DELETE bumps container `updated_at` so sync probes still invalidate after omit.

Full decision record: [docs/adr/105-members-read-api.md](../docs/adr/105-members-read-api.md). Roadmap notes: [docs/react-query-read-model.md](../docs/react-query-read-model.md).
