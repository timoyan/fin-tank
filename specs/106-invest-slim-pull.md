# 106 Invest slim sync pull

Living spec for AI context. ADR: [docs/adr/106-invest-slim-pull.md](../docs/adr/106-invest-slim-pull.md)

## Overview & Requirements

Omit residual **invest-kind** personal transactions from sync pull after dedicated invest／transaction reads are the truth. Remap position trade detail（and verify other invest-history surfaces）off sync-merged store-as-sole-truth. Cash／transfer stay push-only（096）; instruments／positions／invest-year stats stay on existing GETs（101／094）.

| ID | Requirement |
|----|-------------|
| FR-001 | Personal／combined sync pull omits invest-kind trade rows |
| FR-002 | Sync push still accepts investment-trade writes |
| FR-003 | Position trade detail from dedicated transaction reads＋overlay |
| FR-004 | Other store-sole invest surfaces remapped or verified on dedicated paths |
| FR-005 | Soft-deleted invest trades in dedicated reads for LWW; UI hides deleted |
| FR-006 | Settle／dirty refresh via existing personal invalidate（`transactions` domain） |
| FR-007 | 096 cash omit＋101 catalog／domain reads unchanged |
| FR-008 | Force-resync／heal must not require invest dump for funding balances |
| FR-009 | Templates／`portfolio_dirty`／watermark／shared members out of scope |
| FR-010 | Expo／native UI remap out of scope |

**Success**: Cold empty-cache position detail fills in one settled read cycle（SC-001）; sync samples ship zero invest txs（SC-002）; automated empty-cache＋omit tests（SC-003）; writes still work（SC-004）; cash／heal invariants intact（SC-005）.

## Data Model

No D1 schema change.

| Slice | Behavior |
|-------|----------|
| Sync pull `transactions` | Always `[]` |
| Position history GET | `position_id` filter; tombstones＋`quantity`／`position_id` |
| Cash list GET | Unchanged default（exclude buy／sell, active-only） |
| Store | Write buffer／overlay; not sole remote invest truth |

## API Contracts

`GET /api/sync?scope=personal|all`: `data.transactions` always `[]`; `invalidate` may include `"transactions"`.

`GET /api/transactions?position_id=` — include tombstones; invest fields; `exclude_buy_sell` forced off when scoped.

Query key: `queryKeys.personal.transactions.list({ positionId, … })`.

Client: `useMergedPositionTransactions` → `mergeLwwRows` on `id`.

## Architecture & ADR Link

- Server: `apps/web/functions/api/sync.ts`, `transactionsList.ts`, `transactions.ts`
- Client: `useMergedPositionTransactions.ts`, `PositionDetailDialog.tsx`
- Residual personal pull query: `ledgerCategoryTemplates` only

Full decision record: [docs/adr/106-invest-slim-pull.md](../docs/adr/106-invest-slim-pull.md).
