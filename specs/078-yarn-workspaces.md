# 078 Yarn workspaces

Living spec for AI context. ADR: [docs/adr/078-yarn-workspaces.md](../docs/adr/078-yarn-workspaces.md)

## Overview & Requirements

Monorepo: web + presence workspaces; root scripts unchanged in name; D1 persist and `sql/` stay at repo root.

| ID | Requirement |
|----|-------------|
| FR-001 | Yarn 4 workspaces apps/* packages/* |
| FR-002 | Pages unit in `apps/web` |
| FR-003 | Presence worker in `apps/presence` |
| FR-004 | Root script names keep working |
| FR-005 | Persist `.wrangler/state` at root |
| FR-006 | `sql/` at root |
| FR-007 | No product/API/FSD/store behavior change |
| FR-008 | No RN / no api package extract |
| FR-009 | Docs locate web + presence |

**Out of scope**: Expo app (079); extracting shared packages.

## Data Model

N/A (repo layout).

## Contracts

Workspace package names + script forwarding.

## Architecture

Root → `yarn workspace @fin-tank/web|presence …`. See ADR.
