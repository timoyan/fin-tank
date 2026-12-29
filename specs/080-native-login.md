# 080 Native login

Living spec for AI context. ADR: [docs/adr/080-native-login.md](../docs/adr/080-native-login.md)

## Overview & Requirements

Expo signs in with existing accounts via 30-day opaque session; bearer in SecureStore; web cookies unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | Email/password sign-in |
| FR-002 | Show nick + email when signed in |
| FR-003 | 30-day first-party session |
| FR-004 | OS secure store for credential |
| FR-005 | Bearer on identity / logout (no cookie jar) |
| FR-006 | Sign-out revokes server session |
| FR-007 | Browser cookies independent |
| FR-008 | No refresh token |
| FR-009 | No register/reset/biometrics/MCP OAuth |
| FR-010 | No native finance screens/APIs |

**Out of scope**: Expo web auth; finance data UI.

## Data Model

Reuse `sessions`; no new tables.

## Contracts

`native-session`: login opt-in header, bearer on `/api/auth/me` + logout.

## Architecture

`apps/web` auth helpers + `apps/mobile` SecureStore session. See ADR.
