# ADR 029: Portfolio capital tabs

**Date**: 2026-09-27
**Status**: Accepted

## Context
Shared portfolio capital events were a flat list only; users needed monthly book-level P&L / equity without leaving capital UI.

## Decision
1. Wrap capital section in tabs:「明細」reuses `PortfolioCapitalEventLedger`;「月統計」new `PortfolioCapitalMonthlyStats`.
2. Aggregate **whole book** (not per-member): monthly contribute/withdraw/pnl; ending equity = cumulative contribute − withdraw + pnl; monthly net change = same for that month.
3. Backfill continuous months from first active month through last/current with zeros and carried opening/equity.
4. Stay in `manage-portfolio-books`; no schema/API.

## Consequences
- **Positive**: Book overview beside raw events; continuous timeline.
- **Negative**: Book-level only — per-party columns come in 030.
