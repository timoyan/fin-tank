# Living Spec 156: Agent Grant Hardening & Authorization Audit

**Status**: Converged (2026-12-26)
**ADR**: [`docs/adr/156-agent-grant-hardening.md`](../docs/adr/156-agent-grant-hardening.md)
**Roadmap**: Authorization Slice 3 of [`specs/authn-authz-rewrite.md`](authn-authz-rewrite.md)

## 1. Overview & Requirements

Hardens external AI agent (MCP / OAuth 2.1) authorization and auditability across 5 capabilities:

1. **Per-Grant Resource Constraints (US1, FR-001..FR-005)**:
   - Optional `resource_constraints` (`{ ledgerIds?: string[], fundingIds?: string[] }`) on `oauth_grants`.
   - `null` / omitted dimension = unrestricted (backward compatible); explicit `[]` = zero resources permitted for that dimension.
   - Validated at consent time against the consenting user's D1 tank ownership and shared ledger membership (`400` on invalid/foreign IDs).
   - Enforced across all personal & shared MCP read/write tools (list/summary tools exclude disallowed resources; direct reads/writes deny without leaking existence).
   - Selectable via `ConsentResourceSelector` on `/oauth/authorize` and displayed with resolved labels in `OAuthGrantsPanel`.
2. **Owner External MCP Switch on Shared Containers (US2, FR-006..FR-009)**:
   - `allow_mcp_access` (default `1`) on `ledgers` and `portfolio_books`, editable only by the container `owner` (`editor` / `viewer` rejected with `403`; non-member `404`).
   - Disabling (`0`) immediately blocks all `oauth_grant` reads/lists/writes on that container (`external_agent_disabled`) while leaving human SPA/mobile sessions and in-app 「聊聊」 completely unaffected.
   - Exposed as an Owner-only toggle in `LedgerMembersPanel` and `PortfolioMembersPanel`.
3. **Authorization Audit Log (US3, FR-010..FR-011)**:
   - Persists every `oauth_grant` write decision (allow or deny) and every authorization policy denial across MCP and HTTP session guards in `authz_audit_events`.
   - Skips routine allowed read queries; fails safe without breaking availability; 90-day opportunistic retention cleanup.
4. **OAuth Re-Consent Scope Merging (US4, FR-012..FR-013)**:
   - Approving re-consent for an existing `(user, client)` merges newly approved scopes with existing active grant scopes (set union), revokes superseded tokens, and applies the latest consent-screen `resource_constraints` (pre-populated from the prior grant).
   - Denying re-consent (`approve: false`) leaves the existing active grant untouched.
5. **MCP & DCR Rate Limiting (US5, FR-014..FR-015)**:
   - Reuses `auth_rate_buckets` with atomic increments: `/api/mcp` enforces `120` req/min per grant and `240` req/min per user (evaluated after `requireBearer` so invalid tokens still get `401`); `POST /api/oauth/register` enforces `20` req/hr per IP. Exceeded limits return HTTP `429` with `Retry-After`.
   - CIMD remains deferred as optional out of scope.

## 2. Data Model (`sql/migrate_agent_grant_hardening_156.sql` & `sql/schema.sql`)

- **`oauth_grants`**: added `resource_constraints TEXT` (nullable JSON).
- **`ledgers`**: added `allow_mcp_access INTEGER NOT NULL DEFAULT 1`.
- **`portfolio_books`**: added `allow_mcp_access INTEGER NOT NULL DEFAULT 1`.
- **`authz_audit_events`**: new table `(id, user_id, principal_kind, grant_id, capability, resource_type, resource_id, decision, reason, created_at)` with indexes `idx_authz_audit_user_time`, `idx_authz_audit_grant_time`, `idx_authz_audit_created`.
- **`auth_rate_buckets`**: existing table reused with `mcp:grant:<hash>`, `mcp:user:<hash>`, `dcr:ip:<hash>` keys.

## 3. API & MCP Contracts

- **`GET /api/oauth/client?client_id=<id>`** (`account.session`): returns `client_id`, `name`, `existing_grant` (`id`, `scopes`, `resource_constraints` | `null`), and `available_resources` (`funding_locations`, `shared_ledgers`).
- **`POST /api/oauth/consent`** (`account.session`): accepts optional `resource_constraints`; validates ownership/membership (`400` on invalid); unions scopes on re-consent; leaves existing grant intact on `approve: false`.
- **`GET /api/oauth/grants`** (`agent.grant.manage`): includes `resource_constraints` and membership-verified `constraint_labels` (`ledgers`, `fundings`).
- **`PATCH /api/ledgers/[ledgerId]/mcp-access`** & **`PATCH /api/portfolio-books/[bookId]/mcp-access`**: Owner-only `{ allow_mcp_access: boolean }` → `200 { id, allow_mcp_access: 0 | 1, updated_at }`; non-member `404`, non-owner `403`, denials awaited in `authz_audit_events`, broadcasts presence dirty signal.
- **`POST /api/oauth/register`** & **`/api/mcp`**: return `429 { error: "rate_limit_exceeded", retry_after }` with `Retry-After` header when rate limit exceeded.
- **MCP tools**:
  - `allow_mcp_access = 0`: omitted from `list_shared_ledgers`; direct access denied (`forbidden`, audited `external_agent_disabled`).
  - `resource_constraints.ledgerIds` exclusion: omitted from `list_shared_ledgers`; direct access denied (`not_found`, audited `resource_constrained`).
  - `resource_constraints.fundingIds` exclusion: omitted from tank/transaction/report/invest lists; direct read returns `not_found` (audited `resource_constrained`); create/update denied (`forbidden`, audited `resource_constrained`).

## 4. Architecture & ADR Link

- **Backend**: `#fn/oauth/constraints`, `#fn/oauth/grants`, `#fn/oauth/store`, `#fn/oauth/bearer`, `#fn/authz/audit`, `#fn/authz/http` (`authorizeSessionAudited`), `#fn/authRateLimit` (`checkRateLimit`), `#fn/mcp/*`, `apps/web/functions/api/{mcp,oauth/*,ledgers/[ledgerId]/mcp-access,portfolio-books/[bookId]/mcp-access}.ts`, `syncPush/{ledgers,portfolio}.ts`.
- **Frontend**: `apps/web/src/pages/oauth/ui/{AuthorizeConsentPage,ConsentResourceSelector}.tsx`, `apps/web/src/features/manage-oauth-grants/ui/OAuthGrantsPanel.tsx`, `apps/web/src/features/manage-ledgers/{api/ledgerMcpAccessApi.ts,ui/LedgerMembersPanel.tsx}`, `apps/web/src/features/manage-portfolio-books/{api/portfolioMcpAccessApi.ts,ui/PortfolioMembersPanel.tsx}`.
- **Architecture Decision Record**: [`docs/adr/156-agent-grant-hardening.md`](../docs/adr/156-agent-grant-hardening.md).
