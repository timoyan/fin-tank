# ADR 088: Verify Registration Email

**Date**: 2026-09-19  
**Status**: Accepted  

## Context
New accounts were created and immediately granted full access. To ensure users actually control the email address provided (which is crucial for future password resets and account security), the registration flow requires an email verification step. This blocks unverified users from logging in until they confirm their email.

## Decision
1. **Database Schema**: Added `email_verified` (INTEGER NOT NULL DEFAULT 0) to the `users` table and introduced a new `email_verification_tokens` table to store securely hashed verification tokens with a 1-hour expiration.
2. **Registration Flow Bypass**: `POST /api/auth/register` creates the user with `email_verified = 0`, generates a token, and dispatches an email via the existing `fin-tank-mail` worker. Crucially, it **does not** return a session cookie.
3. **Login Enforcement**: `POST /api/auth/login` still refuses a session when `email_verified` is 0. Since 083, that refusal uses the same HTTP 401 and `Invalid email or password` body as an unknown address or a wrong password, so the response does not confirm the account. Resend stays on `POST /api/auth/resend-verification` and on the login page control 「重發驗證信」, which does not wait for a special error.
4. **Verification Flow**: A new endpoint `POST /api/auth/verify-email` verifies the token, marks the user as verified, and returns a session cookie, seamlessly logging the user in.
5. **Testing Backward Compatibility**: To prevent breaking the extensive existing integration test suite (which expects `register` to instantly yield a session), the `register` endpoint implements a secure bypass using `IS_TEST = "1"` from `.dev.vars` / test configurations, automatically verifying the account. Tests specifically targeting the unverified flow pass an `X-Force-Unverified: 1` header.

## Consequences
- **Positive**: Secures account ownership; prevents spam/unreachable accounts; utilizes the existing scalable `fin-tank-mail` architecture.
- **Negative**: Adds a step to the user onboarding flow; requires careful handling of strict-mode React double-mounts to prevent race conditions during token consumption.
