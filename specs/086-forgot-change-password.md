# Feature Specification: Forgot password and change password

**Feature ID**: 086
**Created**: 2026-09-19
**Status**: Implemented

## 1. Overview & Requirements

Web-only. Signed-in people change password from 管理設定 「密碼」 (current + new twice). Signed-out people use 忘記密碼 on login: enter email, always see the same success copy, and if the address has an account they get a one-hour single-use reset link. Native Expo is out of scope.

### Functional Requirements
- **FR-001**: Signed-in web: change password by proving current and typing new twice.
- **FR-002**: New passwords follow registration rules (at least 8 characters).
- **FR-003**: After change, this device stays signed in; other web sessions for that account end.
- **FR-004**: Signed-out login offers 「忘記密碼」 (email only).
- **FR-005**: Forgot-password copy is identical whether or not the email has an account.
- **FR-006**: When the email has an account (and under rate limit), send one time-limited single-use link. Lifetime stated in the message (one hour). If mail cannot send, still show FR-005 copy.
- **FR-007**: A valid unused link sets a new password without the old one; then sign in with the new password.
- **FR-008**: Used, expired, or forged links do not change the password; person can request a new one.
- **FR-009**: Wrong current, mismatched confirm, too-short, or new equal to current: no stored-password change.
- **FR-010**: Native Expo, OAuth consent, invites, nickname: out of scope.
- **FR-011**: Existing email + password sign-in still works.

### Success Criteria
- SC-001: Change-password in one visit (settings → save).
- SC-002: Old password fails next sign-in; new succeeds.
- SC-003: Opening the reset message is enough to set a password within the link lifetime.
- SC-004: Forgot copy identical for registered and unknown emails.
- SC-005: Expired/used link never sets a password.
- SC-006: Existing login/register/session tests still pass.

## 2. Data Model

**Account password** (`users.password_hash`, existing PBKDF2). New ≥ 8; must differ from current.

**Reset permission** (`password_reset_tokens`): `id` (`pwr_`), `user_id`, `token_hash` (SHA-256 of plaintext), `expires_at` (created + 1h), `used_at`, `created_at`. Pending → used | expired. Max 3 unused tokens per user per hour.

**Web session** (`sessions`): change deletes other rows for `user_id` (keep current token); reset deletes all rows for `user_id`.

Plaintext token only in the email URL and reset POST body.

## 3. API Contracts

Base `/api/auth`. Failures `{ "error": "..." }`.

| Method | Path | Auth | Body | Success |
|--------|------|------|------|---------|
| POST | `/forgot-password` | none | `{ email }` | Always 200 `{ ok, message }` (generic). Mail best-effort. |
| POST | `/reset-password` | none | `{ token, password }` | 200 `{ ok }`; all sessions gone. 400 invalid/expired/used/too short/same as current. |
| POST | `/change-password` | session | `{ current_password, new_password }` | 200 `{ ok }`; other sessions gone. 401 wrong current / no session. 400 too short / same. |

UI copy (zh-Hant): 「若此 Email 有帳號，我們已寄出重設連結。」／「連結無效或已過期，請重新申請。」／「密碼已更新。」／「目前密碼不正確。」／「兩次新密碼不一致。」／「密碼至少需要 8 個字元。」／「新密碼不能與目前密碼相同。」

Test ids: `forgot-password-form`, `reset-password-form`, `change-password-form`, `toggle-forgot-password`.

SPA: `/reset-password?token=` (public; `dist/reset-password.html`).

## 4. Architecture & ADR Link

- **Code**: `functions/api/auth/{forgot,reset,change}-password.ts`, `#fn/passwordReset.ts`, `features/change-password`, `pages/reset-password`, LoginPage `forgot` mode, Settings tab `password`.
- **Ops**: Deploy `apps/mail` (`fin-tank-mail`) with `FROM_PASSWORD_RESET` + `MAIL_SEND_SECRET`. Pages: `MAIL_WORKER_URL` + `MAIL_SEND_SECRET`. Remote D1: `sql/migrate_password_reset_086.sql`. See README / `specs/087-mail-worker.md`.
- **ADR**: [ADR 086: Forgot password and change password](../docs/adr/086-forgot-change-password.md)
