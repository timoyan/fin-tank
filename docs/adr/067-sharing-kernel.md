# ADR 067: Sharing kernel

**Date**: 2026-09-27
**Status**: Accepted

## Context

Ledger and portfolio sharing duplicated invite/member/participant rules and list→detail chrome, with occasional permission drift (e.g. portfolio view writers). Product still needs two containers and two HTTP/table surfaces.

## Decision

1. **One rule matrix**: Write when not closed; paused → owner only; else owner+editor. Invite create/revoke and role changes → owner only. Apply to both ledger and portfolio; fix backend gaps to match the matrix.
2. **Separate rate limits**: Invite create ≤20/h and accept ≤30/h **per container kind** (not a global sum).
3. **Keep two data planes**: Distinct tables and public paths; unify implementation under `#fn/sharing` + `src/shared/sharing/`, features re-export.
4. **One list–detail shell**: Desktop side-by-side / mobile drill-in; share page keeps 帳本｜投資 sub-areas using the shell with slots — no merged mixed list, no domain logic inside the shell.
5. **No domain bleed**: Do not change expense/receipts/splits, portfolio capital, personal tanks, or add a second Zustand store.

## Consequences

- **Positive**: One permission story and nav shell; product areas stay independent.
- **Negative**: Two HTTP surfaces remain forever in this design; rule package must stay the single source for both backends.
