# 023 Month group collapse

Living spec for AI context. ADR: [docs/adr/023-month-group-collapse.md](../docs/adr/023-month-group-collapse.md)

## Overview & Requirements

Month stats table: group month totals on group rows; hide duplicate summary rows; groups default collapsed; row click + toolbar expand-all.

| ID | Requirement |
|----|-------------|
| FR-001–003 | Group row shows month totals; no duplicate summary rows; formula/signed Σ (not abs UI sum) |
| FR-004–004a | Visible groups expandable; whole-row toggle + indicator |
| FR-005–007 | Default collapsed; one expand-all control; per-group independent except expand-all |
| FR-008–010 | Read-only; CSV/year/close parity; a11y names/state |

## Data Model

No schema. UI: `expandedGroupKeys: Set<groupName>`; expandable = `hideHeader !== true`.

## Contracts

UI omits `isSummary` rows; CSV may keep them; expand session-only.

## Architecture

- **UI**: `LedgerPanel` state → `LedgerTable` / `LedgerToolbar`; pure `groupMonthTotal`
- See ADR
