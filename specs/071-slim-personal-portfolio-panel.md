# 071 Slim personal portfolio panel

Living spec for AI context. ADR: [docs/adr/071-slim-personal-portfolio-panel.md](../docs/adr/071-slim-personal-portfolio-panel.md)

## Overview & Requirements

Extract one workspace hook from `PersonalPortfolioPanel`; keep list JSX in the root.

| ID | Requirement |
|----|-------------|
| FR-001 | One workspace hook for dialogs/filters/submits |
| FR-002 | NAV auto + manual sync in same hook |
| FR-003 | Behavior freeze |
| FR-004 | Do not edit form child internals / shared books / NAV API |
| FR-005–006 | FSD constraints; export props frozen |
| FR-007–009 | Minimal hook tests; one merge; docs (mark 070 done) |

**Out of scope**: shared portfolio drawer; redesigning position list UI.

## Data Model

No schema changes.

## Contracts

`workspace-hook`, call-site inventory.

## Architecture

`features/portfolio-actions`. See ADR.
