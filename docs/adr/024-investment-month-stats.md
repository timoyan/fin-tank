# ADR 024: Investment month stats

**Date**: 2026-09-27
**Status**: Accepted

## Context
Month report showed category×month only; personal buy spend by instrument was invisible without scanning the ledger.

## Decision
1. Add read-only「投資統計」below ledger: rows = personal instruments with ≥1 buy that year; cols = same 12 months.
2. Cell = Σ `abs(toTWD(amount))` for `kind=buy` only; skip sell/dividend/fee/realized; skip soft-deleted tx/position/instrument; no shared `portfolio_*`.
3. Separate `InvestmentStatsTable` (do not bloat `LedgerTable`); projection in `features/month-report/lib`.
4. CSV export unchanged (categories only); empty year shows empty state, block still visible.
5. Subscribe `instruments`/`positions` (+ rates) from finance store in `LedgerPanel`.

## Consequences
- **Positive**: Buy spend visible in same report year without CSV change.
- **Negative**: Local full-ledger scan until later API features; sells intentionally excluded.
