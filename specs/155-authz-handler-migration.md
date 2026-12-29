# Living Spec: Authorization Handler Migration (Slice 2)

- **Feature**: `155-authz-handler-migration`
- **Status**: Implemented & Converged (2026-12-26)
- **ADR**: [docs/adr/155-authz-handler-migration.md](../docs/adr/155-authz-handler-migration.md)
- **Parent Design**: [specs/authn-authz-rewrite.md](./authn-authz-rewrite.md)

---

## 1. Overview & Requirements

Slice 2 migrates all remaining authenticated Cloudflare Pages Functions HTTP handlers off legacy `requireUser` / bare `authenticate()` calls onto `#fn/authn` + `#fn/authz` with **zero D1 schema changes** and **zero external behavior regressions**.

### Functional Requirements

- **FR-001**: Personal data, portfolio read, statistics, receipts usage, WebSocket (`/api/ws`), and sync pull/push (`/api/sync`) endpoints authenticate into `UserSessionPrincipal` and authorize via `#fn/authz`.
- **FR-002**: Account management, security settings, passkey registration, step-up, registration invites, authenticated OIDC intents (`link` / `step_up`), and OAuth consent endpoints enforce `account.session`.
- **FR-003**: Personal CSV export (`GET /api/export/csv`) enforces `account.export` while preserving `requireStepUp(principal)`.
- **FR-004**: External agent grant endpoints (`GET /api/oauth/grants`, `POST /api/oauth/grants/:grantId/revoke`, `POST /api/oauth/grants/revoke-all`) enforce `agent.grant.manage` while preserving `requireStepUp(principal)` on revoke-all.
- **FR-005**: All remaining shared container endpoints (ledgers, categories, expenses, receipts, receipt images, portfolio books, capital events, participants, invites, members, invite acceptance) authenticate directly into `UserSessionPrincipal` and evaluate container-scoped `authorizeSession` checks.
- **FR-006**: Chat draft patch (`PATCH /api/chat/drafts/:id`) and cancellation (`POST /api/chat/drafts/:id/cancel`) enforce `personal.tx.write`.
- **FR-007**: Zero authenticated HTTP handlers under `apps/web/functions/api/**` or `apps/web/functions/lib/sharing/**` call legacy `requireUser`.
- **FR-008**: Existing HTTP status codes (`401` / `403` / `404`), JSON payloads, `step_up_required` challenges, CSRF protections, public auth/OIDC `sign_in` flows, and LWW sync push `skip` / `reject` semantics remain backward compatible.
- **FR-009**: Zero D1 migrations or schema changes.
- **FR-010**: `#fn/authz` provides reusable HTTP session guards (`requireSessionCapability`, `authorizeSession`) covered by unit and handler tests (`apps/web/functions/lib/authz/http.test.ts`).

---

## 2. Data Model

- **Database Schema**: Unchanged (0 migrations).
- **Policy Types**: Reuses `UserSessionPrincipal`, 12 `Capability` values, and `AuthzResource` from Slice 1 (`154-authz-policy-kernel`).
- **Membership Helpers**: `requireMembership` (`#fn/ledgers`) and `requirePortfolioMembership` (`#fn/portfolioBooks`) accept `AuthUser | UserSessionPrincipal`.

---

## 3. HTTP Guard & Handler Contracts

### `#fn/authz` HTTP Guards (`apps/web/functions/lib/authz/http.ts`)

```ts
export function authorizeSession(
  principal: UserSessionPrincipal,
  capability: Capability,
  resource?: AuthzResource,
): Response | null;

export async function requireSessionCapability(
  request: Request,
  env: AuthEnv,
  capability: Capability,
  resource?: AuthzResource,
): Promise<UserSessionPrincipal | Response>;
```

Default resource resolution when `resource` is omitted:
- `personal.read` | `personal.tx.write` | `personal.tx.update` | `personal.categories.write` | `portfolio.read` → `{ kind: "personal", ownerUserId: principal.userId }`
- `account.session` | `account.export` | `agent.grant.manage` → `{ kind: "account", ownerUserId: principal.userId }`
- `ledger.read` | `ledger.expense.write` | `shared.write` | `shared.invite.manage` → `{ kind: "capability_only" }` (followed by container-scoped `shared_container` check after D1 membership lookup)

### Migrated Handler Groups

| Group | Endpoints | Capabilities |
|---|---|---|
| **A. Personal, Stats, WS & Sync** | `bank-bill-payments`, `banks`, `categories`, `funding`, `ledger-category-templates`, `rates`, `schedules`, `tank-types`, `transactions`, `receipts/usage`, `ws`, `stats/{calendar,recent,year}` (`personal.read`); `fund-nav`, `fund-search`, `instruments`, `loans`, `positions`, `retirement`, `stats/{dividend-year,invest-year,net-worth,net-worth-history,net-worth-history/[month]}` (`portfolio.read`); `sync` GET (`personal.read` + `ledger.read`), POST (`personal.tx.write` + `shared.write`) | `personal.read`, `portfolio.read`, `personal.tx.write`, `ledger.read`, `shared.write` |
| **B. Export, OAuth & Account/Auth** | `export/csv` (`account.export` + step-up); `oauth/grants*` (`agent.grant.manage`, revoke-all + step-up); `oauth/{client,consent}` and all authenticated `auth/*` (`me`, `logout`, `change-password`, `password/add`, `audit-events`, `sessions*`, `identities*`, `email-change/request`, `passkeys*`, `passkey/register/*`, `step-up/*`, `registration-invites*`, `oidc/pending-link/*`, authenticated `oidc/[provider]/{start,callback}` intents) | `account.export`, `agent.grant.manage`, `account.session` |
| **C. Shared Containers, Receipts & Chat Drafts** | `chat/drafts/[id]` PATCH & `cancel` (`personal.tx.write`); `ledgers/*`, `receipt-image/*` (`ledger.read` / `shared.write` / `shared.invite.manage`); `portfolio-books/*` (`portfolio.read` / `shared.write` / `shared.invite.manage`); `{ledger,portfolio}-invites/accept` (`account.session`); `lib/sharing/{inviteHandlers,memberHandlers}` | `personal.tx.write`, `ledger.read`, `portfolio.read`, `shared.write`, `shared.invite.manage`, `account.session` |

---

## 4. Architecture & Verification

- **Architecture & Decisions**: See [ADR 155](../docs/adr/155-authz-handler-migration.md).
- **Tests**:
  - `apps/web/functions/lib/authz/http.test.ts` (16 tests: guard behavior + Group A/B/C representative handler tests)
  - `apps/web/functions/lib/syncHelpers.pure.test.ts` (9 tests: including `viewer` skip precedence on closed/paused shared containers)
  - Full backend suites (`functions/lib/authz/`, `sharing/`, `syncPush/`, `functions/api/`): 29/29 files, 199/199 tests passing.
