# ADR 043: PDF Password Prompt

**Date**: 2026-09-27
**Status**: Accepted

## Context

Prompt users for a password when a bank statement PDF is encrypted. We will catch the `PasswordException` from `pdfjs-dist`, pause the parsing workflow to show a UI prompt in `StatementReconciliationView`, and retry the extraction with the provided password.

## Decision

1. **How `pdfjs-dist` handles passwords** — Catch `PasswordException` when calling `getDocument` and surface it to the UI.

2. **State Management for the Password Flow** — Expand the `useStatementParser` hook to manage the password prompt state.

3. **Structure** — Kept entirely within the `import-bank-statement` feature slice, adhering to FSD principles.

## Consequences

- **Positive**: Catch `PasswordException` when calling `getDocument` and surface it to the UI.
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
