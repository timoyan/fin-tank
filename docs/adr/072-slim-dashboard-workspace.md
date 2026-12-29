# ADR 072: Slim dashboard workspace

**Date**: 2026-09-27
**Status**: Accepted

## Context

`DashboardWorkspace` (~595 lines) mixed store subscriptions, net-worth/month/recent/shared memos, and file-local recent lists.

## Decision

1. **Exactly one** `useDashboardWorkspace` for store + derived metrics; colocate `todayMonthKey` and exported `formatSharedHoldingAmount` in that hook file.
2. **Move** `RecentTxList` / `RecentInvestTxList` to sibling files; **style constants stay** in the root file (`var(--ft-*)` only).
3. **Freeze** export (no required props); do not change finance pure helpers or `DashboardPage`; one merge.

## Consequences

- **Positive**: Dashboard root is layout; derived numbers have a single hook test surface.
- **Negative**: Formatting helper lives in the hook module by deliberate constraint (no extra util file).
