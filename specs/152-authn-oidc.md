# 152 — OpenID Connect Sign-In & Account Linking

> **ADR**: [`docs/adr/152-authn-oidc.md`](../docs/adr/152-authn-oidc.md)  
> **Parent Architecture**: [`specs/authn-rewrite.md`](authn-rewrite.md) (Slice 2 of 3)

## 1. Overview & Requirements

Adds a generic allowlisted OpenID Connect Relying Party built on `openid-client` v6 (Google as first provider) on top of Slice 1's decoupled identity model (`151-authn-identity`), covering sign-in, `REGISTER_MODE`-gated passwordless registration, safe `(issuer, subject)` account collision handling, atomic unverified-shell takeover, 1-hour unverified registration expiration, and Account Settings OIDC link/unlink behind a 10-minute step-up gate.

- **Allowlisted Providers**: Static server-side allowlist (`google` → `https://accounts.google.com`, scopes `openid email profile`) configured via `OIDC_GOOGLE_CLIENT_ID` / `OIDC_GOOGLE_CLIENT_SECRET` (optional `OIDC_PUBLIC_ORIGIN`). Arbitrary user-supplied issuers/discovery URLs are rejected; unconfigured providers are hidden from UI and return `503`.
- **Protocol Security**: Single-use, 10-minute `oidc_login_states` bound to HttpOnly `fin_tank_oidc_state` cookie; PKCE S256 + `nonce` + `state`; module-cached `openid-client` discovery with mandatory `enableNonRepudiationChecks()`; strict boolean `email_verified === true` check; IdP access/refresh tokens discarded immediately; `redirect_to` strictly validated as same-origin relative path (rejecting `\`, control chars, and `//`).
- **Identity & Collision Rules**:
  - Composite key `(issuer, subject)` is the sole federated identity key; IdP email is stored only as `email_snapshot` and never overwrites `users.email`.
  - Existing linked `(issuer, subject)` → `issueSession()` only when `status = 'active'` and `email_verified = 1`.
  - New `(issuer, subject)` + unused email → enforces `REGISTER_MODE` (`open` / `invite` / `closed`, honoring `bootstrap_open`), creates verified passwordless account (`email_verified = 1`, no verification email).
  - Verified-account email collision → never auto-merges; stores browser-bound 10-minute `oidc_pending_links` (`kind = 'collision'`, cookie `fin_tank_oidc_pending`), prompts neutral existing-method login, completes link + revokes other sessions on matching password/Passkey login, and discards if a different user signs in.
  - Non-expired unverified-account email collision → single D1-batch atomic takeover (`EXISTS (... email_verified = 0 AND status = 'active')` on every statement): clears old password/Passkeys/verification tokens/sessions, resets `nickname` from IdP, inserts `user_federated_identities` (`ON CONFLICT DO NOTHING`), sets `email_verified = 1`, and falls back to collision flow on concurrent verification.
  - Unverified registration expiration → 1-hour TTL (`3_600_000` ms); expired unverified accounts are batch-purged (preserving `registration_invites` consumption) prior to collision checks in OIDC callback, `POST /api/auth/register`, and `POST /api/auth/verify-email`.
- **Settings Management, Step-Up & Lockout Prevention**:
  - Linking from Settings requires `sessions.authenticated_at` within 10 minutes (checked at `start`, `callback`, and `pending-link/confirm`). Stale sessions re-verify via password (`userId` + IP rate-limited), Passkey (user-bound `webauthn_challenges` `kind = 'login'`), or existing linked OIDC (`prompt=login`, `max_age=0`, `auth_time` validated).
  - Differing IdP email vs `users.email` creates `kind = 'email_mismatch'` pending link and requires explicit confirmation showing both addresses without changing `users.email`.
  - Cross-account `(issuer, subject)` bindings are rejected (never merge accounts).
  - Linking or unlinking revokes all other active sessions (`destroyOtherSessions`).
  - Unlinking OIDC or deleting a Passkey uses a single atomic guarded `DELETE` requiring remaining sign-in methods `> 1` (`409` if last remaining method).

## 2. Data Model

- **Reused**: `users`, `user_federated_identities` (`UNIQUE(issuer, subject)`), `user_password_credentials`, `user_passkeys`, `sessions` (`authenticated_at`), `webauthn_challenges`.
- **`oidc_login_states`**: `state_hash PRIMARY KEY`, `browser_token_hash`, `provider`, `intent CHECK (intent IN ('sign_in', 'link', 'step_up'))`, `user_id` (FK `users(id) ON DELETE CASCADE`), `nonce`, `code_verifier`, `invite_token` (SHA-256 hash), `redirect_to DEFAULT '/'`, `expires_at`, `consumed_at`, `created_at`, indexed on `expires_at`.
- **`oidc_pending_links`**: `id PRIMARY KEY`, `cookie_token_hash UNIQUE`, `kind CHECK (kind IN ('collision', 'email_mismatch'))`, `target_user_id` (FK `users(id) ON DELETE CASCADE`), `provider`, `issuer`, `subject`, `email_snapshot`, `expires_at`, `consumed_at`, `created_at`, indexed on `target_user_id` and `expires_at`.

## 3. API & UI Contracts

- **Discovery**: `GET /api/auth/register-config` includes `oidc_providers: [{ id, label }]`.
- **OIDC Flow**: `GET /api/auth/oidc/[provider]/start` (`intent=sign_in|link|step_up`), `GET /api/auth/oidc/[provider]/callback`.
- **Pending Links**: `GET /api/auth/oidc/pending-link`, `POST /api/auth/oidc/pending-link/confirm`, `POST /api/auth/oidc/pending-link/cancel`; collision completion hooked into `POST /api/auth/login` and `POST /api/auth/passkey/login/verify`.
- **Identities & Step-Up**: `GET /api/auth/identities`, `DELETE /api/auth/identities/[id]`, `DELETE /api/auth/passkeys/[id]` (atomic lockout guard), `POST /api/auth/step-up/password`, `POST /api/auth/step-up/passkey/options`, `POST /api/auth/step-up/passkey/verify`.
- **Frontend**: `apps/web/src/shared/auth/oidcApi.ts`, FSD slice `apps/web/src/features/manage-oidc/` (`OidcLoginButtons`, `OidcIdentitiesManager`, `StepUpModal`), mounted in `LoginPage.tsx` and `SettingsDrawer.tsx` (`tab === "password"`).

## 4. Architecture & Migration

- **Backend Core (`#fn/authn`)**: `apps/web/functions/lib/authn/{stepUp,signInMethods,unverifiedExpiry}.ts` and `apps/web/functions/lib/authn/oidc/{providers,client,state,pendingLink,accountResolution}.ts`.
- **Remote D1 Migration**: [`sql/migrate_authn_oidc_v1.sql`](../sql/migrate_authn_oidc_v1.sql) (additive `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`).
- **ADR**: [`docs/adr/152-authn-oidc.md`](../docs/adr/152-authn-oidc.md).
