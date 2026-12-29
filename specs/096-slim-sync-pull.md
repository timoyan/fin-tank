# 096 Slim personal sync pull (cash off, invest on)

Living spec for AI context. ADR: [docs/adr/096-slim-sync-pull.md](../docs/adr/096-slim-sync-pull.md)

## Overview & Requirements

Personal `GET /api/sync` **transactions** pull returns only invest kinds. Cash/transfer stay **push-only**. Materialized `fundingLocations.balance` is trusted from sync; local writes use balance **delta**. Heal / force-resync MUST NOT full-project overwrite when cash history is incomplete. Public read APIs 090–095 unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | Personal sync GET `transactions` = invest kinds only |
| FR-002 | Sync POST still accepts all kinds (cash/transfer) |
| FR-003 | Client merge: invest + tombstones; keep local non-invest |
| FR-004 | Heal / force-resync must not incomplete full-ledger overwrite balances |
| FR-005 | Local tank-affecting writes update balances via delta |
| FR-006 | Invest-dependent local UIs keep working via invest pull |
| FR-007 | Cursor, soft-delete shrink, other personal entities unchanged aside from kind filter |
| FR-008 | Auth and scope semantics unchanged |

Invest kinds: `buy`, `sell`, `dividend`, `fee`, `realized`.

## Data Model

No D1 schema change.

| Slice | Behavior |
|-------|----------|
| Sync pull `transactions` | Invest kinds only (personal / all) |
| Client `transactions` | Merge invest (+ id tombstones); retain local cash |
| `fundingLocations.balance` | From sync; updated by write deltas |

## Contracts

`GET /api/sync` (scope `personal` \| `all`):

```sql
AND kind IN ('buy','sell','dividend','fee','realized')
```

in addition to `user_id` + `updated_at > since` (and keyset pagination).

`POST /api/sync`: `changes.transactions` unchanged (all kinds).

## Architecture

- **Server**: `apps/web/functions/api/sync.ts` personal transactions query
- **Merge**: `financeActions/mergeServer.ts` invest + tombstone filter
- **Balances**: `fundingBalance.ts` delta helpers; writers in personalTx / billPayments / loans / portfolio / tanksAndTypes
- **Heal**: `runClientSync` + narrowed `needsFundingBalanceHeal`; `runForceLocalResync` skips rebuild
- See ADR for SQL vs client-only filter and delta vs full rebuild
