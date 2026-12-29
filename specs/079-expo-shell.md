# 079 Expo shell

Living spec for AI context. ADR: [docs/adr/079-expo-shell.md](../docs/adr/079-expo-shell.md)

## Overview & Requirements

Add Expo placeholder app at `apps/mobile`; `yarn mobile` starts it; no auth or finance yet.

| ID | Requirement |
|----|-------------|
| FR-001 | Native package under apps workspace |
| FR-002 | Stable root start command |
| FR-003 | Shows Fin Tank placeholder |
| FR-004 | No native sign-in / API |
| FR-005 | No web UI reuse |
| FR-006 | Web scripts unchanged |
| FR-007 | Docs locate package + future work |
| FR-008 | Do not commit native build caches |

**Out of scope**: login (080); finance screens.

## Data Model

N/A.

## Contracts

None (placeholder UI).

## Architecture

`@fin-tank/mobile` Expo app isolated from `@fin-tank/web`. See ADR.
