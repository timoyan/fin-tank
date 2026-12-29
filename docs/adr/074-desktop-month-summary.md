# ADR 074: Desktop month summary footer

**Date**: 2026-09-27
**Status**: Accepted

## Context

Wide-screen personal 「收支」 table footer was a single unlabeled 「合計」 net cell, while mobile cards already showed balance / income / expense / savings rate.

## Decision

1. **Five footer rows × month columns**: 當月結餘 (淨收入)、總收入、總支出、儲蓄率、投資損益（122 擴充將投資損益自日常收支拆出）— same labels/order as mobile cards.
2. **Shared pure helpers** for both presentations; when income is zero, desktop savings cell shows 「-」 (row still present); mobile keeps hiding the rate block.
3. **Do not** change mobile cards, invest/bank footers, or shared-ledger reports; one merge.

## Consequences

- **Positive**: Desktop footer matches mobile semantics; one calc source.
- **Negative**: Table grows four summary rows — denser but intentional.
