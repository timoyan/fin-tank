# ADR 075: Shared portfolio month PnL total

**Date**: 2026-09-27
**Status**: Accepted

## Context

Shared portfolio capital 「月統計」 showed per-member month PnL but no book-wide sum for the month, forcing mental addition on wide and narrow layouts.

## Decision

1. **Add 「月盈虧合計」**: Desktop column immediately right of 「月份」; mobile on the month title row — sum of that month’s member month-PnL values (same currency).
2. **Do not** change per-member formulas, overview/detail tabs, writes, or invites; **no** cross-month footer total.
3. **Shared pure sum** for desktop/mobile; one merge.

## Consequences

- **Positive**: Instant book-wide month PnL without removing member columns.
- **Negative**: Wider desktop table; label must stay distinct from `{member} 月盈虧`.
