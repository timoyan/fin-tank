# 030 Share portfolio month stats by account

Living spec for AI context. ADR: [docs/adr/030-share-portfolio-month-stats-by-account.md](../docs/adr/030-share-portfolio-month-stats-by-account.md)

## Overview & Requirements

Shared book「月統計」columns expand per capital party (pnl / net CW / equity); remove book-wide columns.

| ID | Requirement |
|----|-------------|
| FR-001–002 / 011 | Remove 本月增減／本月盈虧／全簿期末淨值 |
| FR-003–005a | Dynamic per-party columns; names from member/participant |
| FR-006–008 / 010 | 「-」vs zero; party order by earliest event; read-only; narrow H-scroll |

## Data Model

No schema. Projection `PortfolioCapitalMonthByPartyRow` + `partyKeys` ordered list.

## Contracts

None.

## Architecture

- `getBookCapitalMonthViewsByParty` → `PortfolioCapitalMonthlyStats` column map
- See ADR
