# ADR 069: Slim workspace panels

**Date**: 2026-09-27
**Status**: Accepted

## Context

`LedgerPanel` and `LedgerBooksDrawer` had grown into god components mixing assembly with month-report domain logic and ledger selection/dialog orchestration.

## Decision

1. **`LedgerPanel` → assembly**: Tabs / variant / drawers stay in widget; year projection, dynamic groups, report year sink to `features/month-report`.
2. **`LedgerBooksDrawer` → orchestration modules**: Selection lifecycle, detail tabs, mobile dialog coordination become feature hooks/children; expense form / members / categories stay as mounted children.
3. **Delete dead `variant="drawer"`** path with no callers.
4. **Freeze behavior**; one merge US1→US2→US3; no `processes/`, no second store, no feature↔feature imports; 067 shell remains outer share chrome.

## Consequences

- **Positive**: Widget/drawer files shrink; domain logic lives in the right feature.
- **Negative**: Call-site wiring must stay careful so mount points do not silently change UX.
