# 072 Slim dashboard workspace

Living spec for AI context. ADR: [docs/adr/072-slim-dashboard-workspace.md](../docs/adr/072-slim-dashboard-workspace.md)

## Overview & Requirements

Extract dashboard store/derivations into one hook; split recent-list components out; keep styles on the root.

| ID | Requirement |
|----|-------------|
| FR-001 | One workspace hook for store + memos |
| FR-002 | Recent lists → own files; helpers stay in hook file |
| FR-003 | Behavior freeze |
| FR-004 | Do not change finance pure fns / pages routing |
| FR-005–006 | FSD; export frozen |
| FR-007–010 | Hook unit tests; one merge; docs; styles on root |

**Out of scope**: redesigning dashboard visuals; new metrics APIs.

## Data Model

No schema changes.

## Contracts

`workspace-hook`, call-site inventory.

## Architecture

`widgets/dashboard-workspace`. See ADR.
