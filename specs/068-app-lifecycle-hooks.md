# 068 App lifecycle hooks

Living spec for AI context. ADR: [docs/adr/068-app-lifecycle-hooks.md](../docs/adr/068-app-lifecycle-hooks.md)

## Overview & Requirements

Extract post-login lifecycle from `App.tsx` into named app-layer concerns without changing product behavior.

| ID | Requirement |
|----|-------------|
| FR-001 | Split session / sync / invite / OAuth concerns |
| FR-010 | Logout clears current-account local finance session only |
| FR-002 | Visible behavior equivalent |
| FR-003 | No restored `processes/` directory |
| FR-004 | Single finance store |
| FR-005 | Invite accept still via sharing-kernel APIs |
| FR-006 | No changes to 067 shell / month-report domain |
| FR-007 | One merge; order session → sync → invite/OAuth |
| FR-008–009 | Tests + living docs updated |

**Out of scope**: new sync semantics; sharing permission matrix edits.

## Data Model

No schema changes. Contracts: session, sync-rhythm, invite-oauth.

## Contracts

App-layer hook surfaces only.

## Architecture

`src/app/` hooks composed by `App.tsx`. See ADR.
