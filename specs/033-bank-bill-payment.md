# 033 Bank bill payment

Living spec for AI context. ADR: [docs/adr/033-bank-bill-payment.md](../docs/adr/033-bank-bill-payment.md)

## Overview & Requirements

Bank-level bill payment: record + debit funding balance; history; month-report bank totals. Not ledger transactions.

| ID | Requirement |
|----|-------------|
| FR-001–003 | Show statement day; pay entry; form YYYY-MM / amount / can_pay non-credit-card TWD debit; currency fixed TWD |
| FR-004–005 | Persist `BankBillPayment`; debit balance; no new transaction |
| FR-006–008 | History dialog; soft-delete + balance restore; latest summary only when present |
| FR-009–011 | Month report bank bill section; exclude deleted; empty state; mobile OK |

## Data Model

`BankBillPayment`: id, user_id, bank_id, bill_year_month, amount, currency=`TWD`, debit_funding_id, paid_at, note?, updated_at, is_deleted.

## Contracts

Client store + UI; no dedicated HTTP API in this feature.

## Architecture

- Store actions + `pay-bank-bill` feature; `BillPaymentStatsSection` in `LedgerPanel`
- See ADR
