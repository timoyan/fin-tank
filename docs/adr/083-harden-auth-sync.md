# ADR 083: Harden auth and sync boundaries

**Date**: 2026-09-22  
**Status**: Accepted  

## Context
A read of login, registration, OAuth consent, and sync showed five gaps: login confirmed whether an address existed, registration returned another account's id, refusing an app could send the browser to an unregistered callback, an authorization code was spent before PKCE, and a shared-ledger editor could freeze a row with a far-future modification time. Sync failures also returned internal database text.

## Decision
1. **Uniform login failure**: Unknown address, wrong password, and unverified account all return `401` `{ "error": "Invalid email or password" }` and no session. A missing account still runs password derivation against a dummy hash.
2. **Attempt windows**: Login, registration, and password reset increment hashed counters in `auth_rate_buckets`, keyed by address and by network source. Over the window the response is `429` with one try-later message. In-memory counters were rejected because isolates do not share memory. Invite rows were rejected because they mean something else.
3. **Registration body**: Production success, whether the address is new or already registered, returns only the same message and no `user` id. The existing test shortcut that issues a session stays.
4. **OAuth**: A refusal redirects only to a callback already registered for that client. The authorization code is read and checked (client, callback, resource, PKCE) before it is marked used.
5. **Sync stamps**: A missing or non-numeric `updated_at` is stored as the server time before row validation, so the row is not dropped. A numeric stamp more than five minutes ahead is rewritten to server time. Older stamps stay so offline edits still sync. Sync failures are logged and returned as `sync failed`.

## Consequences
- **Positive**: Address confirmation, callback phishing on deny, code burning, and future-stamp lockout are closed without a second sync path.
- **Negative**: An unverified person who knows their password sees the same failure as a wrong password and must use 「重發驗證信」. Existing databases need `sql/migrate_auth_rate_083.sql` before login, registration, or password reset will succeed.
