# Feature: Verify Registration Email (088)

## 1. Overview & Requirements
**Goal**: As a new user, I want to verify my email address during registration so that I can securely access my account and prove ownership.

### Functional Requirements
- **FR-001**: System MUST create new accounts in an "unverified" state by default.
- **FR-002**: System MUST generate a secure, time-limited verification token upon registration.
- **FR-003**: System MUST send an email containing the verification link/token to the provided email address.
- **FR-004**: System MUST verify the token when accessed and update the account status to "verified".
- **FR-005**: System MUST prevent "unverified" accounts from accessing authenticated application features.
- **FR-006**: System MUST provide a mechanism to resend the verification email.
- **FR-007**: System MUST invalidate old verification tokens when a new one is generated for the same user.
- **FR-008**: System MUST expire verification tokens after 1 hour.

## 2. Data Model

### Modified Table: `users`
- **Added Field**: `email_verified` (`INTEGER NOT NULL DEFAULT 0`)

### New Table: `email_verification_tokens`
```sql
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
```

## 3. API Contracts

- **`POST /api/auth/register` (Modified)**: Returns `200 OK` on successful account creation, but does NOT set the `session_id` cookie.
- **`POST /api/auth/login` (Modified)**: If credentials are correct but `email_verified` is 0, login does not create a session. As of 083 the status is the same 401 `Invalid email or password` used for an unknown address or a wrong password (the earlier 403 `email_unverified` response was removed so it could not confirm the account).
- **`POST /api/auth/verify-email` (New)**: Submits the token (`{ "token": "..." }`) to verify the email and issues a session cookie.
- **`POST /api/auth/resend-verification` (New)**: Requests a new verification email for an unverified account (`{ "email": "..." }`). Always returns 200 OK.

## 4. Architecture & ADR Link
- **ADR**: [docs/adr/088-verify-registration-email.md](../docs/adr/088-verify-registration-email.md)
- **Email Dispatch**: Relies on the existing `fin-tank-mail` worker for delivering verification emails securely without browser-side credential exposure.
- **Testing**: A backdoor environment variable `IS_TEST` combined with `X-Force-Unverified` conditionally bypasses verification to retain compatibility with existing integration tests.
