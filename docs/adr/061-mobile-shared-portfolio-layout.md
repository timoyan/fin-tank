# ADR 061: Mobile shared portfolio layout

**Date**: 2026-09-27
**Status**: Accepted

## Context

On iPhone / iOS standalone PWA, shared-portfolio detail and month-stats tables were clipped or could not scroll to the last row. Nested flex + `overflow: hidden` + `height: 0` tricks in `ShareLayout` → `PortfolioBooksDrawer` → `PortfolioCapitalPanel` → ledger/stats containers fought WebKit height resolution. Capital entry was also inlined inside the scroll tree (wrong z-index vs `--ft-z-dialog`), unlike ledger mobile dialogs.

## Decision

1. **Single mobile flex column**: On mobile with a selected book, `ShareLayout` / `PortfolioBooksDrawer` / `PortfolioCapitalPanel` / `PortfolioCapitalSection` pass `flex: 1; minHeight: 0` and drop the `height: 0` collapse hack.
2. **Scroll on ledger/stats only**: `PortfolioCapitalEventLedger` and `PortfolioCapitalMonthlyStats` use `overflow: auto`, `-webkit-overflow-scrolling: touch`, `overscroll-behavior: contain`, and bottom padding with `env(safe-area-inset-bottom)`.
3. **Capital entry as dialog**: Ship `PortfolioCapitalEntryDialog` (portal, `--ft-z-dialog` / `--ft-z-overlay`); mobile drawer gets a top action row (記一筆資本 / 管理). Desktop two-pane layout stays unchanged.

## Consequences

- **Positive**: Detail and month-stats scroll to the last row on narrow iOS PWA; capital entry matches ledger dialog UX.
- **Negative**: More layout CSS to keep in sync with `docs/mobile-ui.md`; desktop paths must keep the old non-flex constraints.
