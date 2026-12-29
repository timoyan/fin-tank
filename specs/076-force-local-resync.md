# 076 Force local resync

Living spec for AI context. ADR: [docs/adr/076-force-local-resync.md](../docs/adr/076-force-local-resync.md)

## Overview & Requirements

Settings action: confirm → clear local finance cache for current account → full remote pull; 10‑minute success cooldown.

| ID | Requirement |
|----|-------------|
| FR-001 | Entry in manage settings (not header sync) |
| FR-002 | Confirm warns about unsynced loss; cancel = no-op |
| FR-003 | Clear local then full pull |
| FR-004 | Remote data untouched |
| FR-005 | Stay signed in |
| FR-006–008 | 10 min cooldown after success; survives reload; UI explains |
| FR-009 | Offline refuses |
| FR-010 | In-progress busy + no double trigger |

**Out of scope**: changing incremental sync; multi-account wipe.

## Data Model

Local cooldown timestamp per account/device (client); no D1 schema change.

## Contracts

`force-local-resync` client orchestration + existing sync pull with `pullSince=0`.

## Architecture

Settings UI → clear local store/persist → `runClientSync` full pull. See ADR.
