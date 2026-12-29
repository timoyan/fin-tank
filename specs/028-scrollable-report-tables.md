# 028 Scrollable report tables

Living spec for AI context. ADR: [docs/adr/028-scrollable-report-tables.md](../docs/adr/028-scrollable-report-tables.md)

## Overview & Requirements

Independent internal scroll for ledger + invest tables; sticky header/footer; drop invest title.

| ID | Requirement |
|----|-------------|
| FR-001 | No「投資統計」title above invest table |
| FR-002–004 | Independent body scroll; sticky thead/tfoot |
| FR-005 | Flex-grow containers fill remaining height |

## Data Model

None.

## Contracts

None (CSS/layout).

## Architecture

- month-report table wrappers + sticky cells
- See ADR
