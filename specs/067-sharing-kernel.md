# 067 Sharing kernel

Living spec for AI context. ADR: [docs/adr/067-sharing-kernel.md](../docs/adr/067-sharing-kernel.md)

## Overview & Requirements

Unify invite/member/participant **rules** and list–detail **shell** for shared ledgers and portfolios while keeping separate storage and HTTP paths.

| ID | Requirement |
|----|-------------|
| FR-001 | One write/invite/role matrix for both container kinds |
| FR-002 | Observable invite/member UX stays equivalent (except matrix fixes) |
| FR-013 | Per-kind hourly invite create/accept caps (20 / 30) |
| FR-003 | One list–detail shell; two share sub-areas (ledger / portfolio) |
| FR-004 | Shared member/invite management skeleton |
| FR-005 | Separate tables + public paths preserved |
| FR-006–007 | No personal-ledger / tank coupling changes; single finance store |
| FR-008–009 | Shared code in allowed FSD layers; feature re-exports stay |

**Out of scope**: merging schemas; changing splits/capital math.

## Data Model

No new unified table. Rules module + existing ledger/portfolio share entities.

## Contracts

`sharing-rules`, `list-detail-shell`, `http-paths`, call-site inventory under original feature contracts (absorbed here).

## Architecture

`#fn/sharing`, `src/shared/sharing/`, `ShareListDetailShell`, feature re-exports. See ADR.
