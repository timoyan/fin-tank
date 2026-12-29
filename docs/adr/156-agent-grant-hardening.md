# ADR 156: Agent Grant Hardening & Authorization Audit

**Date**: 2026-12-26
**Status**: Accepted (Converged)
**Spec**: [`specs/156-agent-grant-hardening.md`](../../specs/156-agent-grant-hardening.md)
**Roadmap**: Authorization Slice 3 of [`specs/authn-authz-rewrite.md`](../../specs/authn-authz-rewrite.md)

## Context

Slices 1 (`154-authz-policy-kernel`) and 2 (`155-authz-handler-migration`) unified all HTTP, sync, chat, and MCP authorization checks behind `#fn/authz` (`authorize()`), with zero D1 schema changes. Remaining security gaps for external AI agents (MCP / OAuth 2.1) were:
1. Grants were account-wide per scope with no per-tank or per-shared-ledger boundary.
2. Shared container Owners lacked a kill-switch to block third-party MCP agents without affecting human members or in-app 「聊聊」.
3. Authorization denials and delegated MCP writes were not recorded in a dedicated audit trail.
4. Re-consenting an existing OAuth client overwrote previously granted scopes instead of merging incrementally.
5. `/api/mcp` and `POST /api/oauth/register` (DCR) had no rate limits.

## Decisions

### 1. Single Incremental D1 Migration (`sql/migrate_agent_grant_hardening_156.sql`)
- Add `oauth_grants.resource_constraints TEXT` (nullable JSON `{ ledgerIds?: string[], fundingIds?: string[] }`).
- Add `ledgers.allow_mcp_access INTEGER NOT NULL DEFAULT 1` and `portfolio_books.allow_mcp_access INTEGER NOT NULL DEFAULT 1` (backward-compatible default `1`, immediately toggleable to `0` by Owner).
- Create `authz_audit_events` with `(user_id, created_at DESC)`, `(grant_id, created_at DESC)`, and `(created_at)` indexes.
- Mirror all schema additions in `sql/schema.sql`.

### 2. Per-Grant `resource_constraints` & Consent-Time Validation
- `null` or omitted dimension = unrestricted; explicit `[]` = zero resources permitted for that dimension.
- `validateResourceConstraintsForUser` (`#fn/oauth/constraints`) validates ownership/membership in D1 at consent time (`400` on foreign/invalid IDs).
- `findValidAccessToken` → `requireBearer` attaches parsed `resourceConstraints` onto `OAuthGrantPrincipal`.
- All personal and shared MCP read/write tools (including `get_invest_year`, `get_personal_transaction`, `list_transactions`, summary reports, and create/update tools) enforce `fundingIds` / `ledgerIds` so disallowed resources are never leaked.

### 3. Owner-Only External MCP Switch (`allow_mcp_access`)
- Dedicated Owner-only `PATCH /api/ledgers/[ledgerId]/mcp-access` and `PATCH /api/portfolio-books/[bookId]/mcp-access` endpoints resolve container (`404` if missing/deleted) → membership (with legacy owner fallback) → `await authorizeSessionAudited(..., "shared.invite.manage", ...)` (non-member `404`, non-owner `403`, awaited audit log) and broadcast presence dirty signals.
- Propagated through `sharedReads.ts` and `syncPush/{ledgers,portfolio}.ts` (Owner-only on push, matching `sharing_paused`) without creating a parallel sync channel (Constitution V).
- Enforced exclusively for `oauth_grant` via `allowExternalAgent: ledger.allow_mcp_access !== 0` in `#fn/authz` (`authorize()`), leaving `user_session` SPA and in-app 「聊聊」 unaffected.

### 4. Best-Effort `authz_audit_events` Writer (`#fn/authz/audit`)
- Mirrors `#fn/authn/audit.ts`: non-throwing best-effort D1 inserts with 90-day opportunistic retention cleanup (~2% of writes).
- `shouldAuditAuthzDecision` records all denials (`!decision.allow`) and all `oauth_grant` write decisions while skipping routine allowed read queries.
- `authorizeSessionAudited` (`#fn/authz/http`) awaits D1 audit persistence in Workers/Pages Functions rather than firing unawaited promises.

### 5. OAuth Re-Consent Union Scope Merging
- `replaceGrantOnReconsent` (`#fn/oauth/grants`) reads any active grant before revoking, computes the union of existing and newly approved scopes, revokes the superseded grant and its access/refresh tokens, and persists the user's latest consent-screen `resource_constraints`.
- Denying re-consent (`approve: false`) leaves the existing grant untouched.
- `GET /api/oauth/grants` resolves ledger display names with a defense-in-depth membership check so removed members cannot see updated names.

### 6. D1-Backed Atomic Rate Limiting for MCP & DCR
- Reuses existing `auth_rate_buckets` table via a single atomic `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` statement in `#fn/authRateLimit` (`checkRateLimit`).
- Limits: MCP `120` req/min per grant and `240` req/min per user (checked after `requireBearer` so unauthenticated calls still get `401`); DCR `20` req/hour per IP. Excess requests return HTTP `429` with `Retry-After`.
- CIMD remains deferred as optional until a concrete client requires it.

## Consequences

- External agent blast radius is now bounded by both per-grant `resource_constraints` and per-container Owner `allow_mcp_access`.
- Production rollout requires applying `sql/migrate_agent_grant_hardening_156.sql` to remote D1 alongside deploying `apps/web`.
- Completes the 3-slice Authorization roadmap (`154` → `155` → `156`).
