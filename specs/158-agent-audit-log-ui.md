# Living Spec 158: 外部 Agent（MCP）授權稽核紀錄 UI（Agent Authorization Audit Log UI）

**Status**: Converged (2026-12-27)
**ADR**: [`docs/adr/158-agent-audit-log-ui.md`](../docs/adr/158-agent-audit-log-ui.md)

## 1. Overview & Requirements

Exposes a read-only Authorization & External Agent Audit Log inside `設定 → AI 代理` (desktop `/settings` and mobile `/more?tab=settings`) backed by the existing D1 `authz_audit_events` table (zero schema changes):

1. **Authenticated Read API (`GET /api/oauth/audit-events`, FR-001..FR-005)**:
   - Guarded by `requireSessionCapability(request, env, "agent.grant.manage")` (session cookie only; rejects unauthenticated requests and MCP OAuth Bearer tokens with `401`).
   - Queries `authz_audit_events` strictly scoped to `user_id = principal.userId`, ordered `created_at DESC`, with optional `decision` (`"allow" | "deny"`, `400` on invalid value), `grant_id`, and `limit` (clamped `1..100`, default `50`).
   - Enriches each row in `ENRICH_CHUNK_SIZE = 80` batches (respecting Cloudflare D1's 100-bind-parameter limit) with `client_name`, `grant_revoked` (from user's `oauth_grants` + `oauth_clients`), and ownership/membership-verified `resource_label` (including legacy owner-only `ledgers` / `portfolio_books` with `is_deleted = 0`; `null` if deleted or unauthorized).
2. **Audit Log UI (`AgentAuditLog`, FR-006..FR-010)**:
   - Mounted inside `OAuthGrantsPanel` below active OAuth grants.
   - Maps all 12 `Capability` values, all 9 `AuthzDenyReason` values, `principal_kind`, and `resource_type` to Traditional Chinese labels with raw-code fallback.
   - Provides decision filter buttons（「全部」／「僅拒絕」／「僅允許」）, `AppSelect` grant filter (merging active `grants` + event-seen grants + active selection), manual「重新整理」button, `requestIdRef` / `mountedRef` race protection, clear loading / empty / empty-filtered / error states, 90-day / 50-row retention note, `--ft-*` tokens only, `--ft-touch-min` touch targets, and 5 `useState` hooks.

## 2. Data Model

Reuses existing D1 `authz_audit_events` (`idx_authz_audit_user_time`, `idx_authz_audit_grant_time`) with zero migrations. Read projection (`AuthzAuditEventView` / `AuthzAuditEventItem`):
`{ id, principal_kind, grant_id, client_name, grant_revoked, capability, resource_type, resource_id, resource_label, decision, reason, created_at }`.

## 3. API Contract

- **`GET /api/oauth/audit-events`** (`agent.grant.manage`, cookie-only):
  - Query: `decision?: "allow" | "deny"`, `grant_id?: string`, `limit?: number` (`1..100`, default `50`).
  - `200`: `{ events: AuthzAuditEventView[] }`.
  - `400`: `{ error: "Invalid decision filter" }` on invalid `decision`.
  - `401`: unauthenticated or MCP OAuth Bearer token.

## 4. Architecture & ADR Link

- **Backend**: `apps/web/functions/lib/authz/audit.ts` (`listAuthzAuditEvents`, `ENRICH_CHUNK_SIZE = 80`), `apps/web/functions/lib/authz/index.ts`, `apps/web/functions/api/oauth/audit-events.ts`, `apps/web/functions/api/oauth/audit-events.api.test.ts`.
- **Frontend**: `apps/web/src/shared/oauth/oauthApi.ts` (`fetchAuthzAuditEvents`), `apps/web/src/features/manage-oauth-grants/lib/auditLabels.ts`, `apps/web/src/features/manage-oauth-grants/ui/AgentAuditLog.tsx`, `apps/web/src/features/manage-oauth-grants/ui/OAuthGrantsPanel.tsx`, `apps/web/src/features/manage-oauth-grants/ui/AgentAuditLog.test.tsx`, `apps/web/src/features/manage-oauth-grants/ui/OAuthGrantsPanel.test.tsx`.
- **ADR**: [`docs/adr/158-agent-audit-log-ui.md`](../docs/adr/158-agent-audit-log-ui.md).
