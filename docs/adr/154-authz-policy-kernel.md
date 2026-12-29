# ADR 154: Authorization Policy Kernel (Slice 1)

- **Status**: Accepted (Implemented & Converged)
- **Date**: 2026-12-26
- **Feature**: `154-authz-policy-kernel`
- **Living Spec**: [specs/154-authz-policy-kernel.md](../../specs/154-authz-policy-kernel.md)
- **Parent Design**: [specs/authn-authz-rewrite.md](../../specs/authn-authz-rewrite.md)

## Context

After Authentication was rewritten and shipped across Slices `151`–`153` (`#fn/authn` with `UserSessionPrincipal`, cookie-only `authenticate()`, Step-Up, CSRF, and `auth_audit_events`), authorization checks remained scattered across MCP (`requiredScopeForTool` + ad-hoc `canWriteSharedContainer`), in-app conversational assistant ("聊聊" using `requireUser` without capability checks), and sharing hot paths (`inviteHandlers`, `memberHandlers`, `participants`, `portfolioBooks`). Meanwhile, MCP `tools/list` advertised all 20 tools regardless of the caller's OAuth grant scopes, and there was no unified place to enforce future Slice 3 controls (`allow_mcp_access` per shared container and `oauth_grants.resource_constraints`).

## Decisions

1. **Single Pure Policy Kernel (`#fn/authz`) with Zero D1 Schema Changes**
   - Placed under `apps/web/functions/lib/authz/` (`types.ts`, `capabilities.ts`, `authorize.ts`, `index.ts`) and exposed via `#fn/authz` subpath import.
   - `authorize(principal, capability, resource)` is synchronous, pure, and deterministic with zero extra D1 roundtrips.
   - Evaluation order: (1) principal kind eligibility → (2) capability / OAuth scope grant → (3) resource ownership / membership boundary + `allowExternalAgent` + `resourceConstraints` → (4) shared container role & lifecycle matrix (`canWriteSharedContainer` / `canManageInvites`).

2. **Unified `Principal` Union & Credential Isolation**
   - Reuses `UserSessionPrincipal` from `#fn/authn/types` directly; aligns `requireBearer` (`#fn/oauth/bearer`) and `McpAuthContext` to return `OAuthGrantPrincipal` (`kind: "oauth_grant"`); includes `InviteTokenPrincipal` and `InternalPrincipal`.
   - Never-delegable capabilities (`account.session`, `account.export`, `agent.grant.manage`, `portfolio.read`, `shared.write`, `shared.invite.manage`) are omitted from `CAPABILITY_TO_OAUTH_SCOPE` and always denied for `oauth_grant`.

3. **Per-Request MCP Tool Registration Filtering (`tools/list`) + Pre-Transport `tools/call` Gate**
   - `handleMcpRequest` creates a stateless per-request `McpServer`; `registerFinTankTools` only registers tools where `canCallMcpTool(auth, name)` is `true`, so `tools/list` automatically reflects least-privilege granted scopes via the official MCP SDK without response-body rewriting.
   - `gateToolsCallScope` continues running before `transport.handleRequest`, preserving HTTP `403` + `WWW-Authenticate` (`insufficient_scope`) step-up challenges on direct unauthorized `tools/call` and returning `403 { error: "forbidden" }` for any other denial reason.

4. **Real Caller Principal for "聊聊" Reads & Draft Confirmations**
   - `api/chat.ts` and `api/chat/drafts/[id]/confirm.ts` authenticate via `authenticate()` → `UserSessionPrincipal`.
   - All 14 chat read tools declare capabilities in `CHAT_READ_TOOL_CAPABILITIES` (`personal.read`, `ledger.read`, `portfolio.read`).
   - Shared ledger draft confirmations pass the caller's real `UserSessionPrincipal` into `createLedgerExpense` (never synthesizing an `OAuthGrantPrincipal`), ensuring in-app "聊聊" is never blocked when Slice 3 disables external MCP access on a shared ledger.

5. **Reserved `allowExternalAgent` & `resourceConstraints` Hooks for Slice 3**
   - `SharedContainerResource.allowExternalAgent` defaults to `true` in Slice 1; when `false`, denies `oauth_grant` (`external_agent_disabled`) while allowing `user_session`.
   - `OAuthGrantPrincipal.resourceConstraints` (`ledgerIds`, `fundingIds`) intersects when defined; out-of-scope ledgers return non-leaking `not_found` across both `ledgerAccess` and `createLedgerExpense`, and are omitted from `listSharedLedgers`.

## Trade-offs & Deferred Work

- Remaining personal SPA CRUD, sync, CSV, and settings handlers stay on existing auth gates until Slice 2 (`155-authz-handler-migration`).
- D1 migrations (`oauth_grants.resource_constraints`, `ledgers.allow_mcp_access` / `portfolio_books.allow_mcp_access`, `authz_audit_events`), OAuth re-consent scope merging, and MCP/DCR rate limiting are deferred to Slice 3 (`156-agent-grant-hardening`).
- `update_personal_transaction` (`personal.tx.update`) continues mapping to `finance:transactions:create` in Slice 1 to avoid breaking existing OAuth client grants.
