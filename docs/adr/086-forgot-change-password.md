# ADR 086: Forgot password and change password

**Date**: 2026-09-19
**Status**: Accepted

## Context
Accounts use email + PBKDF2 password and HttpOnly (or native Bearer) sessions. There was no self-serve way to change a known password or recover a forgotten one. Native Expo stays login-only (080/084). Recovery must not leak whether an email is registered.

## Decision
1. **Change-password** (signed-in web): `POST /api/auth/change-password` with current + new. Keep this session; delete other `sessions` rows for that user. UI: Settings tab 「密碼」 (desktop 管理設定 and More → 設定).
2. **Forgot-password** (signed-out): `POST /api/auth/forgot-password` always returns the same 200 copy. If the email exists and under 3 unused tokens/hour, store SHA-256 of a one-hour token and try to mail `{origin}/reset-password?token=`.
3. **Reset**: `POST /api/auth/reset-password` consumes the token, updates `password_hash`, deletes **all** sessions. Person signs in with the new password. SPA `/reset-password` is public (trailing-slash tolerant).
4. **Mail is optional at runtime.** Pages calls shared Worker `fin-tank-mail` (`MAIL_WORKER_URL` + `MAIL_SEND_SECRET`). Missing config or send failure still returns generic 200 (FR-005). Production needs a Cloudflare-DNS domain onboarded for Email Sending; From lives on the Worker (`FROM_PASSWORD_RESET`).
5. **No native** forgot/change screens.

## Consequences
- **Positive**: Self-serve recovery; no account enumeration in copy; tokens never stored plaintext.
- **Negative**: Production mail is an operator step (onboard domain, deploy `fin-tank-mail`, secrets, remote `migrate_password_reset_086.sql`). Local/tests do not send mail.
