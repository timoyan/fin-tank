# 151 — Authentication Identity & Session Core

> **ADR**: [`docs/adr/151-authn-identity.md`](../docs/adr/151-authn-identity.md)  
> **Parent Architecture**: [`specs/authn-rewrite.md`](authn-rewrite.md) (Slice 1 of 3)

## 1. Overview & Requirements

Decouples user identity from authentication credentials, upgrades password hashing to `scrypt` with transparent PBKDF2 migration, centralizes all session issuance (`issueSession`) and cookie-only request authentication (`authenticate`) under `#fn/authn`, and removes legacy session Bearer / `X-Fin-Tank-Session` transport while preserving all `users.id` financial data, Passkeys, and MCP OAuth 2.1 access.

- **Identity vs Credentials**: `users` holds identity only (`id`, `email`, `nickname`, `email_verified`, `status`, `created_at`) with no `password_hash`. Password credentials live in optional `user_password_credentials`, allowing passwordless accounts.
- **Password Hashing & Guards**: New passwords use `node:crypto` `scrypt` (`N=16384, r=8, p=1`, format `scrypt$16384$8$1$<saltHex>$<hashHex>`). Legacy `pbkdf2$` hashes verify cleanly and transparently re-hash to `scrypt` on successful login. Passwordless, unverified, or disabled accounts cannot acquire a password or activate via forgot/reset password.
- **Pre-provisioned Federated Identity**: `user_federated_identities` is created with global `UNIQUE(issuer, subject)` for Slice 2 (`authn-oidc`).
- **Unified Session Issuance**: Password login, Passkey login, email verification, and test-mode registration all issue sessions exclusively via `issueSession()`, which enforces `status = 'active'` and `email_verified = 1`.
- **Continuous Request Authentication**: `authenticate()` reads `fin_tank_session` HttpOnly cookie only, verifies session existence, 30-day absolute expiry, 14-day idle expiry, `status = 'active'`, and `email_verified = 1`, refreshing `last_seen_at` and `idle_expires_at` (capped at `expires_at`) on a 5-minute write-throttle.
- **Cookie-Only Web Transport**: Web/business APIs reject `Authorization: Bearer <session_token>` and never emit plaintext session tokens via `X-Fin-Tank-Session`. MCP OAuth 2.1 Bearer access tokens remain completely separate and unaffected.
- **Session Revocation**: Change password revokes all other sessions; reset password revokes all sessions.

## 2. Data Model

- **`users`**: `id TEXT PRIMARY KEY`, `email TEXT NOT NULL UNIQUE`, `nickname TEXT NOT NULL DEFAULT ''`, `email_verified INTEGER NOT NULL DEFAULT 0`, `status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled'))`, `created_at INTEGER NOT NULL`.
- **`user_password_credentials`**: `user_id TEXT PRIMARY KEY` (FK `users(id) ON DELETE CASCADE`), `password_hash TEXT NOT NULL`, `updated_at INTEGER NOT NULL`.
- **`user_federated_identities`**: `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL` (FK `users(id) ON DELETE CASCADE`), `issuer TEXT NOT NULL`, `subject TEXT NOT NULL`, `email_snapshot TEXT`, `created_at INTEGER NOT NULL`, `UNIQUE(issuer, subject)`, indexed on `user_id`.
- **`sessions`**: `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL` (FK `users(id) ON DELETE CASCADE`), `token_hash TEXT NOT NULL UNIQUE`, `authenticated_at INTEGER NOT NULL`, `last_seen_at INTEGER NOT NULL`, `idle_expires_at INTEGER NOT NULL`, `expires_at INTEGER NOT NULL`, `device_summary TEXT NOT NULL DEFAULT ''`, `created_at INTEGER NOT NULL`, indexed on `user_id`, `expires_at`, `idle_expires_at`.
- **`UserSessionPrincipal`** (in-memory): `{ kind: "user_session", userId, email, nickname, sessionId, authenticatedAt }`.

## 3. API & Internal Contracts

- **`#fn/authn` (`apps/web/functions/lib/authn/`)**:
  - `issueSession(db, userId, request, options?)` → checks `status === 'active'` & `email_verified === 1`, creates hashed opaque session + `Set-Cookie`.
  - `authenticate(request, env)` → cookie-only validation + status/verified/abs/idle checks + 5-minute throttled activity refresh → `UserSessionPrincipal | Response`.
  - `signInWithPassword(db, email, password, request)` → joins `users` + `user_password_credentials`, constant-time dummy check, transparent PBKDF2→scrypt re-hash, delegates to `issueSession`.
- **`#fn/auth` (`apps/web/functions/lib/auth.ts`)**: Thin compatibility barrel; `requireUser()` delegates to `authenticate()` and maps `UserSessionPrincipal` → `AuthUser`.
- **Auth Endpoints**: `register`, `login`, `verify-email`, `passkey/login/verify`, `change-password`, `forgot-password`, `reset-password`, `logout` all use `#fn/authn` and `user_password_credentials`.

## 4. Architecture & Migration

- **Runtime**: `apps/web/wrangler.toml` sets `compatibility_date = "2025-01-01"` and `compatibility_flags = ["nodejs_compat"]`; `#fn/authn` aliases configured in `apps/web/package.json` (`imports`) and `apps/web/tsconfig.workers.json` (`paths`).
- **Production D1 Migration**: [`sql/migrate_authn_identity_v1.sql`](../sql/migrate_authn_identity_v1.sql) uses D1-safe in-place `ALTER TABLE users ADD COLUMN status` / `DROP COLUMN password_hash` after backfilling `user_password_credentials`, avoiding `PRAGMA foreign_keys = OFF` and preserving all `users.id` foreign keys.
- **ADR**: [`docs/adr/151-authn-identity.md`](../docs/adr/151-authn-identity.md).
