# 077 Mobile more tabs

Living spec for AI context. ADR: [docs/adr/077-mobile-more-tabs.md](../docs/adr/077-mobile-more-tabs.md)

## Overview & Requirements

Replace mobile More drill-down pages with flat `.ft-subnav` tabs on `/more?tab=…`.

| ID | Requirement |
|----|-------------|
| FR-001 | `.ft-subnav` on `/more` |
| FR-002 | Tabs: account, schedule, settings, rates |
| FR-003 | Default tab = account |
| FR-004 | Account shows nick/email + logout |
| FR-005 | Single route + query tabs |
| FR-006 | Remove embedded back headers |
| FR-007 | Viewport location mapping updated |
| FR-008 | `--ft-*` / reuse subnav |

**Out of scope**: redesigning settings forms; new more sections.

## Data Model

No schema changes.

## Contracts

`more-tab-ui` + URL mapping.

## Architecture

More workspace widget + router/`mapLocationForViewport`. See ADR.
