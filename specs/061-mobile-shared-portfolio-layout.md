# 061 Mobile shared portfolio layout

Living spec for AI context. ADR: [docs/adr/061-mobile-shared-portfolio-layout.md](../docs/adr/061-mobile-shared-portfolio-layout.md)

## Overview & Requirements

Fix iOS PWA clipping/scroll lock on shared investment detail + month stats by repairing the mobile flex/overflow chain and moving capital entry into a proper dialog.

| ID | Requirement |
|----|-------------|
| FR-001 | Fix mobile height/flex on drawer/panel/section; remove conflicting `height: 0` |
| FR-002 | Ledger + month-stats get safe-area bottom padding |
| FR-003 | Touch momentum scroll + `overscroll-behavior: contain` |
| FR-004 | Desktop layout unchanged |
| FR-005 | `PortfolioCapitalEntryDialog` at `--ft-z-dialog`; overlay `--ft-z-overlay` |
| FR-006 | Mobile top actions for capital entry + manage; no inline crush form |

**Out of scope**: domain/finance model changes; redesigning desktop two-pane share.

## Data Model

No schema changes.

## Contracts

UI/layout only — no new HTTP APIs.

## Architecture

Touch points: `ShareLayout`, `PortfolioBooksDrawer`, `PortfolioCapitalPanel` / `Section` / `EventLedger` / `MonthlyStats`, `PortfolioCapitalEntryDialog`. See ADR.
