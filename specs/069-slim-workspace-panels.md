# 069 Slim workspace panels

Living spec for AI context. ADR: [docs/adr/069-slim-workspace-panels.md](../docs/adr/069-slim-workspace-panels.md)

## Overview & Requirements

Thin `LedgerPanel` and `LedgerBooksDrawer` into assemblers; move month-report and drawer orchestration into feature modules.

| ID | Requirement |
|----|-------------|
| FR-001 | `LedgerPanel` assembly-only; domain → `features/month-report` |
| FR-002 | Drawer selection/tabs/mobile dialogs extractable |
| FR-003 | Behavior freeze |
| FR-004 | Do not edit `LedgerExpenseForm` internals / portfolio drawer / schema |
| FR-005 | No `processes/` / second store / feature↔feature |
| FR-006 | Keep 067 share shell |
| FR-007–009 | One merge; tests; docs |

**Out of scope**: expense form slim (070); portfolio drawer.

## Data Model

No schema changes.

## Contracts

`month-report-workspace`, `ledger-drawer-orchestration`, call-site inventory.

## Architecture

Widget assembles; feature owns domain/orchestration. See ADR.
