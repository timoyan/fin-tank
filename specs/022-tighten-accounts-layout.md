# 022 Tighten accounts layout

Living spec for AI context. ADR: [docs/adr/022-tighten-accounts-layout.md](../docs/adr/022-tighten-accounts-layout.md)

## Overview & Requirements

Replace 017 left/right accounts layout with in-content「銀行｜其他」segments; add on segment row; keep 021 single-form + dirty; remount defaults to bank.

| ID | Requirement |
|----|-------------|
| FR-001 | Segment banks|other; each visit defaults to banks |
| FR-002–004 | Full-width active list; add on segment row; form under segment above list |
| FR-003 / 010 | 021 single form + dirty confirm on segment switch |
| FR-005–006 | No duplicate list/section titles; list edit+⋯ unchanged |
| FR-007–009 / 011–012 | Narrow OK; no domain change; drawer width unchanged; segment subordinate to settings tabs; intro above segment |

## Data Model

No schema. UI: `accountsSegment: 'banks' | 'other'` (default banks on mount) + 021 `activeFormSlot`.

## Contracts

Single-column segment layout; bank add menu / other add; dirty gate on segment change; remount → banks.

## Architecture

- **UI**: `FundingManager` owns segment + slot; panels drop own heading add; CSS `.funding-accounts-segment*`
- See ADR
