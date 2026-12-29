# 089 Materialize funding location balances

Living spec for AI context. ADR: [docs/adr/089-materialize-funding-balance.md](../docs/adr/089-materialize-funding-balance.md)

## Overview & Requirements

Tank net-worth and account-row balances read **materialized** `funding_locations.balance` (native currency). Writes that affect water levels rebuild balances from the ledger rules (transactions + bank bill payments), then sync. Portfolio market value and shared-book equity are **unchanged** (still client-side over local detail).

| ID | Requirement |
|----|-------------|
| FR-001 | Persist per-funding native balance with the funding row |
| FR-002 | UI / tank net-worth read materialized balance; must not scan full history for that number |
| FR-003–004 | Tx create/update/delete (incl. transfer) and bill pay create/delete update balances to match ledger rules |
| FR-005 | Rebuild ≡ ledger projection; one-shot heal when all balances 0 but events exist; force local resync rebuilds |
| FR-006 | Balance travels on personal sync; existing funding-row LWW; no full rebuild every sync |
| FR-007–008 | Asset/liability net-worth rules unchanged; portfolio / shared equity formulas unchanged |
| FR-009 | Keep ledger projection for rebuild/tests only |
| FR-010 | Native / MCP water figures use D1 materialized balance |

**Out of scope**: materialize portfolio/shared equity; month-stats SQL; cold/hot tx sync.

## Data Model

- **FundingLocation.balance**: materialized water level (native). Bump `updated_at` when rebuilt.
- **Events**: `transactions` (skip `realized` / deleted per existing `affectsTankBalance`) + `bank_bill_payments` (debit source).
- Rebuild invariant: ∀ active funding id, `balance` ≡ `projectTanksWithBalancesFromLedger`.

## Contracts

| Symbol | Role |
|--------|------|
| `projectTanksWithBalancesFromLedger` | Ledger gold standard (scan txs + bill pays) |
| `getTanksWithBalances` | Daily UI: mirror stored `balance` → Tank |
| `rebuildFundingBalances` / `rebuildFundingBalancesInStore` | Write gold → funding rows |
| `needsFundingBalanceHeal` | All-zero balances + events → rebuild |
| `listFundingLocations` (MCP) | Read `f.balance`; no full-tx SELECT for balances |
| Sync | Existing `fundingLocations` include `balance`; no new endpoint |

## Architecture

- Client: Zustand finance store maintains balances on write; heal in `runClientSync` (personal scope); force resync rebuilds after pull.
- Server: D1 column already present; no DDL migrate required for new DBs.
- See ADR for trade-offs (full rebuild on write vs delta).
