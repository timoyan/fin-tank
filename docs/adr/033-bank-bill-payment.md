# ADR 033: Bank bill payment

**Date**: 2026-09-27
**Status**: Accepted

## Context
Credit-card bill payments were not modeled; reducing tank balance via normal expenses polluted P&L. Users needed bank-level bill pay with statement-day hints and month-report totals.

## Decision
1. New persisted `bankBillPayments[]` in finance state (not `transactions`); currency fixed `TWD`.
2. Actions in `financeActions/billPayments.ts`: create deducts `debit_funding` balance; soft-delete restores when possible.
3. Feature `pay-bank-bill`; bank section shows statement day, pay entry, latest summary, ⋯ history/delete.
4. Month report `BillPaymentStatsSection` after invest table — group by bank for selected `bill_year_month`.
5. Pure helpers in `billPaymentStats.ts` + Vitest.

## Consequences
- **Positive**: Bill pay without fake expense txs; report visibility by bank.
- **Negative**: TWD-only MVP; balance restore fails if debit tank deleted.
