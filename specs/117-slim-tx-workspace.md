# 117 Slim transaction list workspace

Living spec for AI context. ADR: [docs/adr/117-slim-tx-workspace.md](../docs/adr/117-slim-tx-workspace.md)

## Overview & Requirements

Mechanically split `useTransactionListWorkspace` into remote (list RQ／filters／reconcile) and compose (drawer／handlers／quick-add). Keep one public orchestrator with frozen return shape. No new infinite-scroll UX; no sync／API／store-write semantic change.

| ID | Requirement |
|----|-------------|
| FR-001 | Split into list remote vs compose zones; single public hook |
| FR-002 | Panel／consumers keep importing `useTransactionListWorkspace` |
| FR-003 | Freeze GET `/api/transactions`, query keys, pagination, optimistic reconcile, form copy |
| FR-004 | No finance write／sync／D1 change |
| FR-005 | Do not add new product infinite-scroll UX; keep `fetchMoreListedTxs` |
| FR-006 | Existing workspace tests stay green |
| FR-007 | Update codebase-health next-cut #3 |

**Success**: Tests green（SC-001）; zero import churn（SC-002）; orchestrator much shorter than ~803（SC-003）; health accurate（SC-004）.

**Out of scope**: Sharing converge; sync rhythm; Month report／dashboard compose rewrite.

## Data Model

No D1／schema change. Listed rows remain `Transaction` after remote map + optimistic patch. Filters: `from`／`to`／`categoryId` → `queryKeys.personal.transactions.list`.

## API Contracts

Public: `useTransactionListWorkspace()` return keys frozen (filters, `listedTxs`, compose fields, handlers, `fetchMoreListedTxs`, loading／error, catalogs).

Internal modules (not public API):

- `transactionListRemote.ts` — pure helpers
- `useTransactionListRemote.ts` — list RQ／reconcile
- `useTransactionListCompose.ts` — form／handlers

No new HTTP routes.

## Architecture & ADR Link

```text
apps/web/src/widgets/transaction-list/ui/
├── transactionListRemote.ts
├── useTransactionListRemote.ts
├── useTransactionListCompose.ts
├── useTransactionListWorkspace.ts    # thin orchestrator
└── useTransactionListWorkspace.test.tsx
```

Full decision record: [docs/adr/117-slim-tx-workspace.md](../docs/adr/117-slim-tx-workspace.md).
