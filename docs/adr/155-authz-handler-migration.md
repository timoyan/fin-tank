# ADR 155: Authorization Handler Migration (Slice 2)

- **Status**: Accepted (Implemented & Converged)
- **Date**: 2026-12-26
- **Feature**: `155-authz-handler-migration`
- **Living Spec**: [specs/155-authz-handler-migration.md](../../specs/155-authz-handler-migration.md)
- **Parent Design**: [specs/authn-authz-rewrite.md](../../specs/authn-authz-rewrite.md)

## Context

After Slice 1 (`154-authz-policy-kernel`) introduced `#fn/authz` and converged MCP, conversational assistant ("聊聊"), and sharing write/invite hot paths, ~70 authenticated Cloudflare Pages Functions HTTP handlers across personal APIs, statistics, sync, CSV export, account/security/passkey/OIDC settings, OAuth consent/grants, chat drafts, and remaining shared container endpoints still called the legacy `requireUser` wrapper (`#fn/auth`) or bare `authenticate()` without declaring capabilities through `authorize()`.

## Decisions

1. **Reusable HTTP Session Capability Guard in `#fn/authz/http.ts`**
   - Added `requireSessionCapability(request, env, capability, resource?)` and `authorizeSession(principal, capability, resource?)` in `apps/web/functions/lib/authz/http.ts`, re-exported from `#fn/authz`.
   - Automatically maps default resources by capability (`personal.*` / `portfolio.read` → `{ kind: "personal", ownerUserId }`; `account.*` / `agent.grant.manage` → `{ kind: "account", ownerUserId }`; `ledger.*` / `shared.*` → `{ kind: "capability_only" }` at entry, followed by container-scoped `{ kind: "shared_container", ... }` after membership lookup).
   - Maps policy denials deterministically (`401` on authn failure, `404` on `not_member`, `403 { error: "Forbidden" }` on all other deny reasons) using a local `jsonError` helper to avoid any `#fn/authz → #fn/auth` import cycle.

2. **Direct `UserSessionPrincipal` Flow & Membership Helper Widening**
   - Widened `requireMembership` (`#fn/ledgers`), `requirePortfolioMembership` (`#fn/portfolioBooks`), and sharing handler factories (`inviteHandlers.ts`, `memberHandlers.ts`) to accept `AuthUser | UserSessionPrincipal`.
   - Eliminated all `requireUser`, `isAuthUser`, and `userSessionFromAuthUser` calls across `apps/web/functions/api/**` and `apps/web/functions/lib/sharing/**` (0 remaining matches).

3. **Explicit Handler-Level Capabilities & Step-Up Preservation**
   - Migrated all personal read/stats/ws/sync handlers (`personal.read`, `portfolio.read`, `personal.tx.write`, `ledger.read`, `shared.write`), CSV export (`account.export`), OAuth grants (`agent.grant.manage`), OAuth consent & authenticated `/api/auth/*` settings/passkey/OIDC handlers (`account.session`), chat drafts (`personal.tx.write`), and shared container/receipt/participant handlers (`ledger.read`, `portfolio.read`, `shared.write`, `shared.invite.manage`).
   - Preserved all existing `requireStepUp(principal)` gates (`403 { code: "step_up_required" }`), CSRF middleware, tolerant cookie-clearing `POST /api/auth/logout`, and public OIDC `sign_in` flows.

4. **Sync Push LWW `viewer` Precedence Preserved**
   - Routed `decideLedgerExpenseWrite` and `decidePortfolioChildWrite` (`apps/web/functions/lib/syncHelpers.ts`) through `#fn/authz` `authorize()`, explicitly mapping `viewer` (`forbidden_role`) to `{ action: "skip" }` ahead of `sharing_paused` and `container_closed` rejections so read-only viewers syncing cached containers never receive spurious `rejected[]` entries.

## Trade-offs & Deferred Work

- Zero D1 schema changes / zero migrations in Slice 2.
- Mutating net-worth snapshot routes (`POST /api/stats/net-worth-history`, `PUT`/`DELETE /api/stats/net-worth-history/[month]`) use `portfolio.read` (never delegable to OAuth grants) since no separate `portfolio.write` capability exists in Slice 1/2.
- `oauth_grants.resource_constraints`, shared container Owner `allow_mcp_access` D1 column & UI toggle, `authz_audit_events`, OAuth re-consent scope merging, and MCP/DCR rate limiting remain scoped to Slice 3 (`156-agent-grant-hardening`).
