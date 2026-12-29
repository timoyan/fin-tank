# Feature: Harden auth and sync boundaries (083)

## 1. Overview & Requirements
**Goal**: A person trying addresses and passwords cannot tell accounts apart, a refused app cannot send the browser off-site, and a shared edit cannot freeze a record in the future.

### Functional Requirements
- **FR-001**: Login uses one failure response for an unknown address, a wrong password, and an unverified account, and does not create a session in those cases.
- **FR-002**: A missing account still spends the same password-check work as a real account.
- **FR-003**: Login, registration, and password-reset requests are limited per address and per network source. Over the limit, the response is the same try-later refusal.
- **FR-004**: Registering an address that already exists does not return that account's id. The visible success text matches a new registration.
- **FR-005**: The login screen offers another verification mail without a distinct unverified error. The confirmation does not state that the address is unverified.
- **FR-006**: Refusing an app redirects only when the callback is on that app's registered list.
- **FR-007**: An authorization code stays usable until the client id, callback, and proof have all been checked, and is then spent once.
- **FR-008**: Client modification times more than five minutes ahead of the server are stored as the server time. Times inside that window, and past times, are kept. A missing or non-numeric time is stored as the server time instead of dropping the row.
- **FR-009**: Sync failures are logged on the server and returned as a generic failure.

### Windows
- Login: 20 per address and 100 per network source, each 15 minutes.
- Registration: 10 per address and 80 per network source, each hour.
- Password reset: 10 per address and 60 per network source, each hour. An invalid email shape does not count.

## 2. Data Model

### New Table: `auth_rate_buckets`
```sql
CREATE TABLE IF NOT EXISTS auth_rate_buckets (
    bucket_key TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    hit_count INTEGER NOT NULL
);
```
`bucket_key` is `login|register|forgot` + `:` + `email|ip` + `:` + a SHA-256 of the action, kind, and value. It is not a raw email or IP. No foreign key. Rows are not part of sync.

### Authorization code (existing)
No new columns. `used_at` stays null until client, redirect, resource, and PKCE succeed. The update that sets `used_at` also requires `used_at IS NULL` and `expires_at` still in the future.

### Synced row stamp
No schema change. Before validation, a top-level `updated_at` that is missing or not a finite number becomes server time. A finite number more than five minutes ahead is also rewritten to server time.

## 3. API Contracts

- **`POST /api/auth/login`**: 400 when email or password is missing. 429 `{ "error": "Too many attempts; try again later" }` when a window is over. 401 `{ "error": "Invalid email or password" }` for unknown email, wrong password, and unverified account, with no `Set-Cookie`. 200 and `Set-Cookie` only when the password matches and the account is verified.
- **`POST /api/auth/register`**: 429 with the same try-later error when a window is over. Production success, new or existing: 200 `{ "message": "Registration successful. Please check your email to verify your account." }` and no `user`. `IS_TEST=1` without `X-Force-Unverified` still returns `user` and `Set-Cookie`.
- **`POST /api/auth/forgot-password`**: Invalid email shape stays the generic 200 and does not count. A valid shape over the window is 429. Otherwise the generic 200.
- **`POST /api/oauth/consent`**: Unknown client or an unregistered `redirect_uri` is 400 and has no `redirect_to`, including when `approve` is false. A registered redirect with `approve: false` returns `redirect_to` on that origin with `error=access_denied` and no `code`.
- **`POST /api/oauth/token`**: Wrong verifier, client, or redirect is `invalid_grant` and leaves the code unused. A matching proof returns tokens once.
- **`GET` / `POST /api/sync`**: Unhandled failure is 500 `{ "error": "sync failed" }`.

## 4. Architecture & ADR Link
- **ADR**: [docs/adr/083-harden-auth-sync.md](../docs/adr/083-harden-auth-sync.md)
- **Attempt storage**: Durable D1 counters, not isolate memory and not invite rows.
- **Login resend**: 「重發驗證信」 stays on the login page. While a resend is in flight the login, forgot-password, and register controls are disabled, and a late response is ignored if the person has already left that attempt.
- **Migration**: New databases get `auth_rate_buckets` from `sql/schema.sql`. Existing databases use `sql/migrate_auth_rate_083.sql`. Do not wipe the database.
