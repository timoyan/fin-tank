# 063 Optimize query round-trips

Living spec for AI context. ADR: [docs/adr/063-optimize-query-roundtrips.md](../docs/adr/063-optimize-query-roundtrips.md)

## Overview & Requirements

Cut D1 / MCP / client projection waste without changing sync pagination contracts or business totals.

| ID | Requirement |
|----|-------------|
| FR-001 | Incremental sync batch-probes empty tables |
| FR-002 | Sync JSON / 1000-row page / cursor compatible with 038/060 |
| FR-003 | `getMonthStats` uses `>=` / `<` date bounds |
| FR-004 | `getPersonalSnapshot` parallelizes independent reads after rates |
| FR-005 | `getYearProjections` ≡ twelve `getMonthProjection` calls |
| FR-006 | Tests cover probe, MCP range, year bucketing |

**Out of scope**: new sync channel / change-log table; schema migrations.

## Data Model

No DDL. Conceptual: `TableProbeDef`, `YearProjections = Record<month, Record<categoryId, number>>`.

## Contracts

See probe rules: skip when `since=0` or mid-cursor; empty change → empty `data`; response shape unchanged.

## Architecture

`functions/api/sync.ts`, MCP `projections.ts`, `shared/model/finance/projections.ts`, `LedgerPanel`. See ADR.
