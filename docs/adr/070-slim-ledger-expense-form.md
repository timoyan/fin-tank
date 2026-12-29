# ADR 070: Slim ledger expense form

**Date**: 2026-09-27
**Status**: Accepted

## Context

`LedgerExpenseForm` (~700 lines) mixed hydrate/FX state, save validation/payload, and receipt upload orchestration in one file.

## Decision

1. **Three modules**: `useLedgerExpenseFormState`, pure `buildLedgerExpenseSavePayload` (no store calls), `useLedgerExpenseReceipts`.
2. **Root assembles** existing Basics/Currency/Split/Receipts/ReadOnly children; **public props frozen**.
3. **Behavior freeze**; one merge US1→US2→US3; minimal unit + RTL smoke; no SplitEditor/backend/R2 contract changes.

## Consequences

- **Positive**: Save logic is pure-testable; receipts and field state evolve independently.
- **Negative**: Three hooks must stay in sync on success paths (flash/clear still outside pure builder).
