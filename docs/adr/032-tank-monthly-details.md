# ADR 032: Tank monthly details

**Date**: 2026-09-27
**Status**: Accepted

## Context
Dashboard tank cards showed balances only; users needed a quick current-month in/out list without leaving overview.

## Decision
1. Click tank card → dialog for **calendar current month** only (no in-dialog month picker).
2. Filter store `transactions` where `source_funding_id|dest_funding_id === tank.id` and date prefix `YYYY-MM`; exclude `is_deleted`.
3. Single list newest-first covering ledger + invest kinds; show date, title (transfer wording / category / instrument), signed amount colors.
4. New feature slice `tank-monthly-details`; entity `TankSummary` opens via state/callback — close via X / Esc / overlay.

## Consequences
- **Positive**: Fast month activity peek tied to current balance context.
- **Negative**: No historical months in dialog — use full transaction list for that.
