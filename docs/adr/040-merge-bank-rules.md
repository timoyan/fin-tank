# ADR 040: Merge bank statement rules

**Date**: 2026-09-27
**Status**: Accepted

## Context
Statement LLM rules lived as standalone `BankStatementProfile` + global「銀行規則」tab, disconnected from the bank users edit in accounts settings.

## Decision
1. Add `statement_rules_text` and `statement_hints_json` on `Bank`; edit inline in `BanksPanel`.
2. Remove top-level Bank Rules navigation/UI; migrate existing profiles onto matching banks.
3. `import-bank-statement` reads rules from the selected bank; keep LLM rules + hints JSON fields.

## Consequences
- **Positive**: Rules live with the bank; one less settings surface.
- **Negative**: Migration must map old profiles carefully; deprecated profile entity removed from active use.
