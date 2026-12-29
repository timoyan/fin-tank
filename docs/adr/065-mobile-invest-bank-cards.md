# ADR 065: Mobile invest & bank cards

**Date**: 2026-09-27
**Status**: Accepted

## Context

Month-report 「投資」 (`InvestmentStatsTable`) and 「銀行」 (`BillPaymentStatsSection`) still used wide 12-month tables on phones after 064 fixed 「收支」.

## Decision

1. **Same breakpoint**: `< 768px` → `MobileInvestCards` / `MobileBankCards`; desktop tables unchanged.
2. **Parity with 064**: Horizontal month tabs (auto-center selection), month summary card, per-instrument / per-bank detail cards, hide-zero toggle (default hide), empty states.
3. **Tokens / glass-panel**: Match Ocean Glass and vertical scroll norms.

## Consequences

- **Positive**: Invest and bank month stats readable on mobile without horizontal page scroll.
- **Negative**: Three mobile card surfaces (ledger/invest/bank) to keep visually aligned.
