# ADR 119: Sharing converge (invite API + Members controller)

**Date**: 2026-10-02  
**Status**: Accepted  

## Context

067 extracted sharing paths／roles／writeAccess, but ledger and portfolio still duplicated invite／member／participant HTTP clients, Members-panel orchestration, and Pages Function invite handlers. Health cut #4 required a behavior-freeze converge before any third shared container.

## Decision

1. **`createSharingContainerApi(kind, labels)`** in `@/shared/sharing/containerApi` — one client for members, invites, accept, participants; feature modules stay thin wrappers with frozen export names and Chinese labels.
2. **`useShareMembersController(adapter)`** — shared refresh／invite／role／guest orchestration; `adapterRef` keeps refresh stable when parents pass inline adapters; domain JSX (tables, pause copy, invite URL format) stays in feature panels.
3. **`createInviteHandlers(config)`** in `#fn/sharing` — GET／POST invite factory; route files remain thin; D1 tables and public paths stay split (`ledger_invites`／`portfolio_invites`).
4. **Out of scope** — Drawer／ShareLayout merge; members／revoke route factories; schema unification; sync／WS changes.

## Consequences

- **Positive**: New shared-container kind can reuse SPA factory + controller + invite handler config instead of copying API trees.
- **Negative**: Domain member／invite UI still differs (ledger sections vs portfolio inline lists).
- **Follow-ups**: Optional third cut — Drawer／Panel shell; members／revoke backend factory.
