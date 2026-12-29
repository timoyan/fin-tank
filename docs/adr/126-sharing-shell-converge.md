# ADR 126: Sharing converge cut #3 (UI shells + Members / Revoke handlers)

**Date**: 2026-11-23  
**Status**: Accepted  

## Context

119 converged sharing API clients (`createSharingContainerApi`), member controllers (`useShareMembersController`), and backend `invites` GET/POST handlers (`createInviteHandlers`). Health cut #3 targeted the remaining duplicated list/header UI shells (`*BooksPanel` and selected header components, where `PortfolioBooksPanel` also lacked open/closed status filtering) and backend `members` / `invites/:id/revoke` route handlers.

## Decision

1. **`ShareBooksPanelShell` & `ShareDetailHeaderShell`** in `@/shared/ui/` (`apps/web/src/shared/ui/`) — stateless shells built with `--ft-*` design tokens and `<fieldset aria-label>` open/closed status tabs; `LedgerBooksPanel`, `PortfolioBooksPanel` (adding `"open" | "closed"` filtering parity), `LedgerBooksDrawerHeader`, and `PortfolioBookSelectedHeader` compose them while keeping feature exports and prop compatibility frozen.
2. **`createMemberHandlers<TMember>` & `createInviteRevokeHandler<TMember>`** in `#fn/sharing` (`apps/web/functions/lib/sharing/memberHandlers.ts`, `inviteHandlers.ts`) — parameterized with `TMember extends MemberLike` type-guard predicates (`isMemberRow: (value) => value is TMember`, removing wrapper casts in routes) and closed D1 table unions (`MemberTableName`, `ContainerTableName`); route files in `api/ledgers` and `api/portfolio-books` become thin config adapters, while `DELETE` continues bumping parent container `updated_at` and triggering `notifyDirty` via `waitUntil`.
3. **Standardized revoke & PATCH guards** — `createInviteRevokeHandler` converges on `ledgers` semantics (`404 "Invite not found"`, `400 "Invite is not pending"`, `UPDATE ... AND status = 'pending'`, returning `{ success: true, id, status: "revoked" }`); `onRequestPatch` guards non-null object payloads and string `user_id`/`role` fields (`400`) before `.trim()`.
4. **Out of scope** — D1 schema unification, sync watermark / WebSocket semantics, `participants` endpoints, and feature-specific detail bodies.

## Consequences

- **Positive**: Shared ledgers and shared portfolio books share identical panel/header chrome and closed-container switching; A4 (`members` / `revoke`) Workers API tests are complete across both containers; future shared containers reuse `@/shared/ui/Share*` shells and `119/126` factories.
- **Negative**: Domain member tables and detail drawer contents remain per-feature.
- **Follow-ups**: None required for sharing convergence (`docs/codebase-health.md` §1 marked all three cuts done).
