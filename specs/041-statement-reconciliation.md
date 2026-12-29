# 041 Statement Reconciliation

Living spec for AI context. ADR: [docs/adr/041-statement-reconciliation.md](../docs/adr/041-statement-reconciliation.md)

## Overview & Requirements

Bring the personal statement parsing functionality directly into the existing `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog`. Add an "Upload Statement" action to the dialog header, parse the statement, display the results in the dialog, and automatically compare the parsed records against existing client-side `transactions` using a +/- 3 day date tolerance. Highlight any parsed records that are missing from the ledger and provide a "Quick Add" button to quickly resolve the gap using the existing Add Transaction drawer.

| ID | Requirement |
|----|-------------|
| FR-001 | The system MUST provide a file upload interface (for images/PDFs) inside the bank/credit card reconciliation dialog. |
| FR-002 | The system MUST parse the uploaded file using the specific parsing rules associated with the current bank/credit card account. |
| FR-003 | The system MUST display the parsed statement records (Date, Description, Amount) in the UI immediately after parsing succeeds. |
| FR-004 | The system MUST automatically query the existing ledger transactions for the account within the date range of the parsed statement. |
| FR-005 | The system MUST run a matching algorithm comparing parsed records to ledger transactions based primarily on exact Amount and Date (with a defined tolerance). |
| FR-006 | The system MUST visually highlight parsed records that fail to match any ledger transaction. |
| FR-007 | The matching algorithm MUST account for 1-to-1 cardinality (e.g., two $100 expenses on the statement require two $100 expenses in the ledger to fully match). |

**Success**: SC-001 Users can initiate a statement upload and see parsed, compared results within 10 seconds.; SC-002 The matching algorithm correctly identifies missing transactions with a high degree of accuracy (exact amount matches within a time window).; SC-003 User time spent reconciling an account is reduced by at least 50% compared to manual side-by-side checking.

## Data Model

This feature does not introduce any new persisted tables or fields to the database. It utilizes the existing `statement_rules_text` and `statement_hints_json` on the `banks` table.
## Ephemeral Entities
### Parsed Statement Record (Client-Side State)
Represented by `BankStatementDraftRow` with an additional matching status.
```typescript
type ReconciliationRow = BankStatementDraftRow & {
  // true if a matching transaction is found in the ledger within +/- 3 days
  // false if no match is found (should be highlighted)
  isMatched: boolean; 
  // Reference to the matched transaction ID (optional, for debugging or direct linking)
  matchedTxId?: string;
};
```

## API Contracts

No dedicated HTTP/API contract files for this feature (UI / client-local or covered by existing sync).

## Architecture & ADR Link

To strictly follow FSD boundaries ("同層 slice 不可互引"), `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog` will be lifted from `src/features/` to `src/widgets/`. As widgets, they are allowed to compose and import functionality from multiple feature slices, including the extracted `useStatementParser` and `statementMatcher` hooks from `src/features/import-bank-statement`. This resolves the CRITICAL cross-slice dependency violation.

Key decisions:
- **Placement of Upload Button**: Add the "Upload Statement" button to the header of `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog`. - **Rationale**: Keeps the user within the context of the account they are reviewing. - **Alternatives considered**: A separate floating button for statement parsing, which was rejected because it removes the user from the context of the specific bank account.
- **Matching Algorithm & Highlighting**: Perform a client-side comparison inside the dialog after the statement is parsed. We will query the Zustand `transactions` slice filtered by the `tank.id` (or credit card ID) within the date range of the statement. The match condition will be `abs(ledgerTx.amount) === abs(parsedTx.amount)` and `abs(ledgerTx.date - parsedTx.date) <= 3 days`. - **Rationale**: All transactions are already loaded in the client-side Zustand store (`useFinanceStore`), making a client-side match instant and efficient. - **Alternatives considered**: Server-side matching, which is unnecessary since the client has all the data.
- **"Quick Add" Missing Transactions UX**: For any highlighted parsed row, display a "➕" (Add) button. Clicking it will open the existing Add Transaction drawer (`openCreateExpense` or similar), pre-filling the Date, Amount, and Description. Once added, the dialog will re-run the matching algorithm on focus or state change, causing the highlight to disappear. - **Rationale**: Reuses the existing transaction creation forms without building a custom batch-add interface, aligning with the "manual action" scope constraint while greatly improving speed. - **Alternatives considered**: 1-click batch import, which was explicitly ruled out of scope in the spec.
- **Handling the Parsed State**: The parsed statement state (array of `BankStatementDraftRow`) will be kept in the local React state of the dialog component (`useState`). - **Rationale**: It's ephemeral data. If the user closes the dialog, the parsed data is cleared. If the user clicks "Quick Add", the Add Transaction drawer opens *over* the dialog (since it's a global shell drawer), so the dialog is not unmounted, preserving the state. - **Alternatives considered**: Storing it in Zustand. Rejected because it's only relevant to the currently open dialog.

Full decision record: [docs/adr/041-statement-reconciliation.md](../docs/adr/041-statement-reconciliation.md).
