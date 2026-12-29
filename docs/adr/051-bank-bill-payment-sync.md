# ADR 051: 銀行繳費雲端同步

**Date**: 2026-09-27
**Status**: Accepted

## Context

`bankBillPayments` lived only on the client. Multi-device / reinstall lost paid-bill state. Need personal sync parity with other personal entities while keeping the product rule that bill payments do **not** become `transactions`.

## Decision

1. **D1 table + LWW** — Persist `bank_bill_payments` (`PK (user_id, id)`); upsert uses `ON CONFLICT … WHERE excluded.updated_at > …`.
2. **Personal sync change key** — Wire `bankBillPayments` through sync scope, pull／push (`sync.ts` / `syncPush/personal`), client change keys, and `mergeServer` LWW.
3. **Domain boundary** — Sync does not invent ledger rows; “繳費不進 transactions” stays.

## Consequences

- **Positive**: Paid-bill state survives reinstall and syncs across devices with existing personal sync machinery.
- **Negative**: Extra D1 table／migration and sync payload size for users with many bill rows.
