# ADR 071: Slim personal portfolio panel

**Date**: 2026-09-27
**Status**: Accepted

## Context

`PersonalPortfolioPanel` (~618 lines) owned dialogs, filters, trade/add/price submits, and NAV sync orchestration inline.

## Decision

1. **Exactly one** `usePersonalPortfolioWorkspace`: US1 dialogs/filters/trades/add/price; US2 mount auto-sync + manual sync/dataSource — same hook.
2. **Root keeps** list/chip/Dialog JSX; **do not** force-split list markup.
3. **Freeze** public export (no required props); leave form child internals alone; one merge US1→US2→US3.

## Consequences

- **Positive**: Panel root is assembly; sync rules colocated with workspace actions.
- **Negative**: One large hook file — acceptable per YAGNI vs more modules.
