# ADR 096: Slim personal sync pull (cash off, invest on)

**Date**: 2026-09-24  
**Status**: Accepted  

## Context

Phases 090–095 moved personal **reads** off the full local cash ledger. Funding display already uses materialized `fundingLocations.balance` (089). New/cleared clients still downloaded every cash/transfer row via `GET /api/sync`, which blocked true slim sync and made heal/force-resync dangerous if a full ledger project ran without remote cash history.

## Decision

1. **Personal sync GET `transactions`** — SQL filter `kind IN ('buy','sell','dividend','fee','realized')` (scopes that include personal). Soft-delete shrink, cursor, other personal tables unchanged.
2. **Push unchanged** — POST still accepts all transaction kinds (cash/transfer included) with LWW.
3. **Client merge** — Apply invest rows + tombstones (`is_deleted === 1`); do not remove pre-existing local non-invest rows absent from pull.
4. **Write-path balances** — Local writes that affect tanks update `fundingLocations.balance` via **delta** (reverse prev / apply next), not full `projectTanksWithBalancesFromLedger`.
5. **Heal / force-resync** — `needsFundingBalanceHeal` ignores invest-only ledgers; force local resync does not rebuild balances from incomplete cash history (trust pulled `fundingLocations`).

## Consequences

- **Positive**: New sessions skip cash detail download; invest UIs and local cash writes stay correct; materialized balances survive wipe+pull.
- **Negative**: Multi-device cash detail is no longer reconciled via sync pull (API reads remain source of truth for cash lists). Cash soft-delete tombstones are not pulled this phase.
