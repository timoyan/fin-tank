# 051 銀行繳費雲端同步

Living spec for AI context. ADR: [docs/adr/051-bank-bill-payment-sync.md](../docs/adr/051-bank-bill-payment-sync.md)

## Overview & Requirements

將 `bankBillPayments` 納入 personal sync：D1 表、pull／push、client change keys、mergeServer LWW。不改「不進 transactions」語意。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 將個人 `bankBillPayments` 持久化至 D1 並經 personal sync 推送／拉取。 |
| FR-002 | System MUST 使用與其他個人實體相同的 LWW（`updated_at`）合併。 |
| FR-003 | System MUST 在登出清除本地後，可從雲端還原未刪除的繳費紀錄。 |
| FR-004 | System MUST NOT 改變繳費「不進 transactions」的產品語意。 |

**Success**: SC-001 登出再登入後，先前已同步的繳費紀錄 100% 可在歷史中找回（同帳號）。; SC-002 個人 sync 迴歸：既有 banks／transactions 等仍正常。

## Data Model

D1 `bank_bill_payments` — PK `(user_id, id)`; columns: `bank_id`, `bill_year_month`, `amount`, `currency`, `debit_funding_id`, `paid_at`, `note`, `updated_at`, `is_deleted`. Client entity remains `bankBillPayments` in the finance store.

## API Contracts

### Contract: bank_bill_payments sync

Change key: `bankBillPayments`  
Table: `bank_bill_payments`  
PK: `(user_id, id)`  
Columns: id, user_id, bank_id, bill_year_month, amount, currency, debit_funding_id, paid_at, note, updated_at, is_deleted  
LWW: `ON CONFLICT DO UPDATE … WHERE excluded.updated_at > bank_bill_payments.updated_at`

## Architecture & ADR Link

Touch: `sql/schema.sql` + migrate, `functions/api/sync.ts`, `syncPush/personal`, sync scope (server＋client), `mergeServer`. Domain: payments stay out of `transactions`.

Key decisions:
- **D1 + LWW**: upsert by `(user_id, id)` with `updated_at` win
- **Change key**: `bankBillPayments` on personal sync
- **No ledger side-effect**: sync does not create transactions

Full decision record: [docs/adr/051-bank-bill-payment-sync.md](../docs/adr/051-bank-bill-payment-sync.md).
