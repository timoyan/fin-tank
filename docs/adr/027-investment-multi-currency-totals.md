# ADR 027: Investment multi-currency totals

**Date**: 2026-09-27
**Status**: Accepted

## Context
026 added a separate「該月投資總計（按幣別）」glass panel under the invest table, duplicating totals visually.

## Decision
1. Pass `totalsByCurrency?: Record<currency, Record<month, number>>` into `InvestmentStatsTable`.
2. Render one `<tfoot>` row per currency labeled `合計 ({currency})`.
3. Remove the separate glass-panel block from `LedgerPanel`.

## Consequences
- **Positive**: Totals live with the invest grid; less vertical chrome.
- **Negative**: Multi-currency years grow footer row count.
