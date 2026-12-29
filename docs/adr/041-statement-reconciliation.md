# ADR 041: Statement Reconciliation

**Date**: 2026-09-27
**Status**: Accepted

## Context

Bring the personal statement parsing functionality directly into the existing `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog`. Add an "Upload Statement" action to the dialog header, parse the statement, display the results in the dialog, and automatically compare the parsed records against existing client-side `transactions` using a +/- 3 day date tolerance. Highlight any parsed records that are missing from the ledger and provide a "Quick Add" button to quickly resolve the gap using the existing Add Transaction drawer.

## Decision

1. **Placement of Upload Button** — Add the "Upload Statement" button to the header of `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog`. - **Rationale**: Keeps the user within the context of the account they are reviewing. - **Alternatives considered**: A separate floating button for statement parsing, which was rejected because it removes the user from the context of the specific bank account.

2. **Matching Algorithm & Highlighting** — Perform a client-side comparison inside the dialog after the statement is parsed. We will query the Zustand `transactions` slice filtered by the `tank.id` (or credit card ID) within the date range of the statement. The match condition will be `abs(ledgerTx.amount) === abs(parsedTx.amount)` and `abs(ledgerTx.date - parsedTx.date) <= 3 days`. - **Rationale**: All transactions are already loaded in the client-side Zustand store (`useFinanceStore`), making a client-side match instant and efficient. - **Alternatives considered**: Server-side matching, which is unnecessary since the client has all the data.

3. **"Quick Add" Missing Transactions UX** — For any highlighted parsed row, display a "➕" (Add) button. Clicking it will open the existing Add Transaction drawer (`openCreateExpense` or similar), pre-filling the Date, Amount, and Description. Once added, the dialog will re-run the matching algorithm on focus or state change, causing the highlight to disappear. - **Rationale**: Reuses the existing transaction creation forms without building a custom batch-add interface, aligning with the "manual action" scope constraint while greatly improving speed. - **Alternatives considered**: 1-click batch import, which was explicitly ruled out of scope in the spec.

4. **Handling the Parsed State** — The parsed statement state (array of `BankStatementDraftRow`) will be kept in the local React state of the dialog component (`useState`). - **Rationale**: It's ephemeral data. If the user closes the dialog, the parsed data is cleared. If the user clicks "Quick Add", the Add Transaction drawer opens *over* the dialog (since it's a global shell drawer), so the dialog is not unmounted, preserving the state. - **Alternatives considered**: Storing it in Zustand. Rejected because it's only relevant to the currently open dialog.

5. **Structure** — To strictly follow FSD boundaries ("同層 slice 不可互引"), `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog` will be lifted from `src/features/` to `src/widgets/`. As widgets, they are allowed to compose and import functionality from multiple feature slices, including the extracted `useStatementParser` and `statementMatcher` hooks from `src/features/import-bank-statement`. This resolves the CRITICAL cross-slice dependency violation.

## Consequences

- **Positive**: Add the "Upload Statement" button to the header of `TankMonthlyDetailsDialog` and `CreditCardReconciliationDialog`. - **Rationale**: Keeps the user within the context of the account they are reviewing. - **Alternatives c
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
