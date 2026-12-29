# 153 — Authentication Session Operations, Step-Up Coverage, CSRF Protection & Security Audit Log

> **ADR**: [`docs/adr/153-authn-session-ops.md`](../docs/adr/153-authn-session-ops.md)  
> **Parent Architecture**: [`specs/authn-rewrite.md`](authn-rewrite.md) (Slice 3 of 3)

## 1. Overview & Requirements

Completes the authentication rewrite by adding self-service device/session management, full 10-minute step-up verification across all high-risk account operations (plus other-session revocation on credential/email changes), global CSRF `Origin`/`Referer` enforcement for state-changing cookie requests, and an immutable security audit log (`auth_audit_events`).

- **Device & Session Management**:
  - Authenticated users can list all active (non-expired, non-idle-expired) sessions showing device summary, creation/last-seen/expiry timestamps, and `is_current` indicator (with opportunistic expired-row cleanup).
  - Users can revoke any single other session (immediately invalidating it; self-revocation is blocked with `400 cannot_revoke_current_session`) or revoke all other devices in one click (`revoked_count`).
- **Full Step-Up Verification & High-Risk Credential Ops**:
  - `requireStepUp(principal)` enforces `sessions.authenticated_at` within 10 minutes (returning `403 { error, code: "step_up_required" }`) across all 7 high-risk operations:
    1. Personal financial CSV export (`GET /api/export/csv`)
    2. Adding a password to a passwordless account (`POST /api/auth/password/add`, `409` if password already exists, min 8 chars, `scrypt`)
    3. Adding a Passkey (`POST /api/auth/passkey/register/{options,verify}`)
    4. Deleting a Passkey (`DELETE /api/auth/passkeys/[id]`, preserving atomic last-method lockout guard)
    5. Linking or unlinking an OpenID identity (`DELETE /api/auth/identities/[id]` + Slice 2 link flow)
    6. Requesting an account email change (`POST /api/auth/email-change/request`)
    7. Revoking all external MCP/OAuth agent grants (`POST /api/oauth/grants/revoke-all`)
  - Adding a password, adding/deleting a Passkey, linking/unlinking OIDC, and completing an email change all revoke other active sessions (or all sessions if email change is confirmed from a browser without a matching session).
  - Email change sends a single-use 1-hour verification link to the **new** email address (`email_change_tokens`); `users.email` is only updated atomically on confirmation (`status = 'active' AND email_verified = 1`), and session revocation executes only after both token consumption and user update succeed.
- **Global CSRF `Origin` Enforcement**:
  - `apps/web/functions/api/_middleware.ts` calls `verifyCsrfOrigin()` before every `/api/*` handler.
  - Enforced on `POST`/`PUT`/`PATCH`/`DELETE` requests carrying `fin_tank_session` cookie; validates `Origin` (or fallback `Referer` origin when `Origin` is absent) against `url.origin`, `X-Forwarded-Proto` + `Host`, and optional `PUBLIC_APP_ORIGIN` (never trusting `X-Forwarded-Host`; rejecting `Origin: null` and missing headers with `403 csrf_origin_mismatch`).
  - Safe methods (`GET`, `HEAD`, `OPTIONS`), unauthenticated endpoints, and Bearer-authenticated MCP/OAuth requests are unaffected.
- **Authentication Security Audit Log**:
  - `auth_audit_events` records sign-in (password/Passkey/OIDC success & failure), sign-out, session revoke / revoke-others, step-up (password/Passkey/OIDC success & failure), password add/change/reset, Passkey add/delete, OIDC link/unlink/collision/takeover, email change request/confirm, and bulk MCP agent revocation.
  - Strict metadata key allowlist (`provider`, `method`, `reason`, `target_session_id`, `passkey_name`, `revoked_count`, `new_email_domain`); zero passwords, hashes, tokens, or secrets are ever stored. Users view their 50 most recent events in Account Settings.

## 2. Data Model

- **Reused**: `users`, `user_password_credentials`, `user_passkeys`, `user_federated_identities`, `sessions`, `oauth_grants` / `oauth_access_tokens` / `oauth_refresh_tokens`.
- **`email_change_tokens`**: `id PRIMARY KEY`, `user_id` (FK `users(id) ON DELETE CASCADE`), `new_email`, `token_hash UNIQUE`, `expires_at`, `used_at`, `created_at`, indexed on `user_id` and `expires_at`.
- **`auth_audit_events`**: `id PRIMARY KEY`, `user_id` (nullable FK `users(id) ON DELETE CASCADE`), `event_type`, `outcome CHECK (outcome IN ('success', 'failure'))`, `device_summary DEFAULT ''`, `metadata_json DEFAULT '{}'`, `created_at`, indexed on `(user_id, created_at DESC)` and `created_at`.

## 3. API & UI Contracts

- **Middleware**: `apps/web/functions/api/_middleware.ts` (`403 csrf_origin_mismatch`).
- **Sessions**: `GET /api/auth/sessions`, `DELETE /api/auth/sessions/[id]`, `POST /api/auth/sessions/revoke-others`.
- **Credential & Account Ops**: `POST /api/auth/password/add`, `POST /api/auth/email-change/request`, `POST /api/auth/email-change/confirm`, `POST /api/oauth/grants/revoke-all`, upgraded step-up/revocation/audit on `GET /api/export/csv`, `POST /api/auth/passkey/register/{options,verify}`, `DELETE /api/auth/passkeys/[id]`, `DELETE /api/auth/identities/[id]`.
- **Audit**: `GET /api/auth/audit-events` (latest 50 for `principal.userId`).
- **Frontend**:
  - Shared: `apps/web/src/shared/auth/StepUpModal.tsx` (promoted from `features/manage-oidc`), `apps/web/src/shared/auth/sessionOpsApi.ts`.
  - Feature slice `apps/web/src/features/manage-sessions/`: `SessionsManager`, `SecurityAuditLog`, `AddPasswordSection`, `EmailChangeSection`, `lib/formatDateTime.ts`.
  - Updated: `CsvExportSection`, `OidcIdentitiesManager`, `PasskeyManager`, `OAuthGrantsPanel`, `SettingsDrawer.tsx`, `App.tsx` + `useEmailChangeConfirmOnLoad.ts` + `useSessionBootstrap.ts` (`refreshUser()`).

## 4. Architecture & Migration

- **Backend Core (`#fn/authn`)**: `apps/web/functions/lib/authn/{csrf,audit,emailChange,stepUp}.ts` + `#fn/oauth/store.ts` (`revokeAllGrantsForUser`).
- **Remote D1 Migration**: [`sql/migrate_authn_session_ops_v1.sql`](../sql/migrate_authn_session_ops_v1.sql) (additive `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`).
- **ADR**: [`docs/adr/153-authn-session-ops.md`](../docs/adr/153-authn-session-ops.md).
