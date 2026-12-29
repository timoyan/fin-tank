# 070 Slim ledger expense form

Living spec for AI context. ADR: [docs/adr/070-slim-ledger-expense-form.md](../docs/adr/070-slim-ledger-expense-form.md)

## Overview & Requirements

Split `LedgerExpenseForm` into state hook + pure save builder + receipts hook without changing props or UX.

| ID | Requirement |
|----|-------------|
| FR-001 | State/hydrate/FX → `useLedgerExpenseFormState` |
| FR-002 | Validate + payload → pure builder (no store) |
| FR-003 | Receipts → `useLedgerExpenseReceipts` (separate) |
| FR-004 | Behavior freeze |
| FR-005–006 | No SplitEditor/API/R2/`processes`/second store |
| FR-007 | Public props frozen |
| FR-008–010 | Minimal tests + docs; one merge |

**Out of scope**: redesigning split UI; changing receipt quotas.

## Data Model

No schema changes.

## Contracts

`expense-form-state`, `build-save-payload`, `receipts-orchestration`.

## Architecture

All under `features/manage-ledgers`. See ADR.
