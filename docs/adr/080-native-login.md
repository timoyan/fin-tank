# ADR 080: Native login session

**Date**: 2026-09-27
**Status**: Accepted

## Context

Expo shell needed first-party sign-in without inventing refresh tokens or MCP OAuth pairs, while keeping the web HttpOnly cookie path intact.

## Decision

1. **Same opaque session** (`sessions.token_hash`, 30 days).
2. **`requireUser` / logout**: Cookie **or** `Authorization: Bearer`; cookie wins if both present; bearer never hits MCP token tables.
3. **Opt-in token in login JSON**: Body includes `token` only when `X-Fin-Tank-Session: token`; web omits header → cookie-only.
4. **No CORS changes** for auth (RN fetch ≠ browser CORS); Expo web login out of scope.
5. **Native**: `EXPO_PUBLIC_API_URL`, SecureStore key `fin_tank_session`, email/password → identity + sign-out screens; local ocean token constants; no finance APIs.

## Consequences

- **Positive**: One session model for web + native; web XSS surface unchanged.
- **Negative**: Clients must send the opt-in header to receive a bearer; misconfigured API URL is a common device footgun.
