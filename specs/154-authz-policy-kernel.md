# Living Spec: Authorization Policy Kernel (Slice 1)

**Feature**: `154-authz-policy-kernel` | **Status**: Implemented & Converged (2026-12-26) | **ADR**: [ADR 154](../docs/adr/154-authz-policy-kernel.md)

## 1. Overview & Requirements

Introduces a single centralized authorization policy kernel (`apps/web/functions/lib/authz/`, imported as `#fn/authz`) with **zero D1 schema changes**, converging external agent MCP endpoints, in-app conversational assistant ("聊聊"), and shared container hot paths onto one deterministic decision function `authorize(principal, capability, resource)`.

- **Principal unification & credential isolation**: Unifies `user_session` (cookie-only `#fn/authn`), `oauth_grant` (OAuth Bearer `#fn/oauth/bearer`), `invite_token`, and `internal` into one `Principal` union without mixing cookie and Bearer credentials.
- **Capability catalog**: Defines 12 stable internal capabilities and a single authoritative OAuth scope mapping (`CAPABILITY_TO_OAUTH_SCOPE`). Non-delegable capabilities (`account.*`, `agent.grant.manage`, `portfolio.read`, `shared.write`, `shared.invite.manage`) are always denied for `oauth_grant`.
- **MCP convergence & `tools/list` filtering**: All 20 MCP tools declare their capability in `MCP_TOOL_CAPABILITIES`. `registerFinTankTools` filters registered tools per request so `tools/list` advertises only tools authorized by the grant's scopes; direct unauthorized `tools/call` continues returning HTTP `403` + `WWW-Authenticate` (`insufficient_scope`).
- **"聊聊" convergence**: `POST /api/chat` and `POST /api/chat/drafts/:id/confirm` authenticate via `authenticate()` → `UserSessionPrincipal`. All 14 read tools (`CHAT_READ_TOOL_CAPABILITIES`) and draft confirmation writes (personal, shared ledger, shared portfolio capital) pass through `authorize()` using the caller's real `UserSessionPrincipal`.
- **Sharing hot paths**: Invite, member, participant, and portfolio-book write checks route through `#fn/authz` (`shared.invite.manage` / `shared.write`), preserving exact HTTP status codes and error messages.
- **Slice 3 readiness**: `SharedContainerResource.allowExternalAgent` (default `true`; denies `oauth_grant` when `false`, never blocks `user_session`) and `OAuthGrantPrincipal.resourceConstraints` (`ledgerIds`, `fundingIds`) are implemented and unit-tested.

## 2. Data Model (In-Memory Types, Zero D1 Migrations)

- **`Principal`** (`apps/web/functions/lib/authz/types.ts`):
  - `UserSessionPrincipal` (re-exported from `#fn/authn/types`, `kind: "user_session"`)
  - `OAuthGrantPrincipal` (`kind: "oauth_grant"`, `userId`, `clientId`, `grantId`, `scopes`, `resource`, `resourceConstraints?: { ledgerIds?: readonly string[]; fundingIds?: readonly string[] } | null`)
  - `InviteTokenPrincipal` (`kind: "invite_token"`, `tokenHash`, `containerKind`, `containerId`)
  - `InternalPrincipal` (`kind: "internal"`, `source: "cron"`)
- **`Capability`** (`apps/web/functions/lib/authz/capabilities.ts`):
  - Delegable to OAuth: `personal.read` (`finance:read`), `personal.tx.write` (`finance:transactions:create`), `personal.tx.update` (`finance:transactions:create`), `personal.categories.write` (`finance:categories:create`), `ledger.read` (`finance:ledgers:read`), `ledger.expense.write` (`finance:ledger-expenses:create`).
  - Session-only (never OAuth): `portfolio.read`, `shared.write`, `shared.invite.manage`, `account.session`, `account.export`, `agent.grant.manage`.
- **`AuthzResource`**: `personal` (`ownerUserId`, `fundingId?`), `shared_container` (`containerKind`, `containerId`, `role`, `status?`, `sharingPaused?`, `allowExternalAgent?`), `account` (`ownerUserId?`), `capability_only`.
- **`AuthorizationDecision`**: `{ allow: true } | { allow: false; reason: AuthzDenyReason; requiredScope?: string }`.

## 3. API & Module Contracts

- **`#fn/authz` (`apps/web/functions/lib/authz/index.ts`)**: Exports `authorize`, `canCallMcpTool`, `userSessionFromAuthUser`, `CAPABILITY_TO_OAUTH_SCOPE`, `MCP_TOOL_CAPABILITIES`, `CHAT_READ_TOOL_CAPABILITIES`, lookup helpers, and all types.
- **MCP (`#fn/mcp/server`, `tools`, `ledgerAccess`, `ledgerReads`, `createLedgerExpense`)**:
  - `tools/list` returns only tools passing `canCallMcpTool(auth, name)`.
  - `gateToolsCallScope` returns `403 { error: "insufficient_scope" }` + `WWW-Authenticate` step-up header for missing scope, or `403 { error: "forbidden" }` for other denials.
  - `resolveLedgerAccess` & `createLedgerExpense` return non-leaking `not_found` for non-members and `resource_constrained`, and `forbidden` for viewer/paused/closed/`external_agent_disabled`. `listSharedLedgers` filters rows via `authorize()` for `OAuthGrantPrincipal`.
- **"聊聊" (`api/chat.ts`, `#fn/chatReads`, `api/chat/drafts/[id]/confirm.ts`, `#fn/chatWrites/confirm`)**:
  - Evaluates `authorize(principal, capability, resource)` on every read tool and draft confirmation write using the real `UserSessionPrincipal`.
- **Sharing (`#fn/sharing/{inviteHandlers,memberHandlers}`, `api/{ledgers,portfolio-books}/.../participants*`, `#fn/portfolioBooks`)**:
  - Delegates `shared.invite.manage` and `shared.write` checks through `authorize()`, preserving `403` `"Insufficient role"` and existing write rules.

## 4. Architecture & ADR Link

- Design decisions & trade-offs: [ADR 154 — Authorization Policy Kernel](../docs/adr/154-authz-policy-kernel.md)
- Parent multi-slice roadmap: [specs/authn-authz-rewrite.md](./authn-authz-rewrite.md) (next: Slice 2 `155-authz-handler-migration`, Slice 3 `156-agent-grant-hardening`)
