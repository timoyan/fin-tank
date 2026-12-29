# 037 Remove liabilities

Living spec for AI context. ADR: [docs/adr/037-remove-liabilities.md](../docs/adr/037-remove-liabilities.md)

## Overview & Requirements

Net worth excludes liability tank balances; hide liability summary column; tighten bank list actions/layout.

| ID | Requirement |
|----|-------------|
| FR-001–003 | NW must not subtract liabilities; hide liability column; consistent everywhere |
| FR-004–005 | Compact visible 繳費/紀錄 actions; denser bank account cards |

## Data Model

No schema. Projection/UI change only.

## Contracts

None.

## Architecture

- `getTanksNetWorthTwd` + `TankSummaryNetWorthCard` / bank section UI
- See ADR
