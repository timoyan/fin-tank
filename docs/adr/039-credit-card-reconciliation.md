# ADR 039: Credit card reconciliation

**Date**: 2026-09-27
**Status**: Accepted

## Context
Users reconciling physical credit-card statements needed a bank-scoped, oldest-first spend list without mixing other tanks.

## Decision
1. Show「信用卡對帳」only when the bank has ≥1 `FundingLocation.kind === "credit_card"`.
2. Full-screen dialog lists txs whose `source_funding_id` is one of that bank's credit-card tanks; sort `date` ascending.
3. New feature slice `credit-card-reconciliation`; entity emits `onReconcile(bankId)`; page/widget mounts dialog (FSD: entity must not import feature UI).

## Consequences
- **Positive**: Statement-friendly chronological review per bank.
- **Negative**: Client filter over local txs; very large histories depend on prior sync completeness.
