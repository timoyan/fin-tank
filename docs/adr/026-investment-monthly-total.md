# ADR 026: Investment monthly total

**Date**: 2026-09-27
**Status**: Accepted

## Context
Month report lacked a quick per-month investment total broken out by currency (users had to scan instrument rows).

## Decision
1. Aggregate personal investment txs with existing `isPersonalInvestmentTransaction` for the report months.
2. Show「當月投資合計」as totals **per currency** (no forced FX into one base).
3. Keep scope inside `widgets/month-report` (+ hooks); no new FSD slice / schema.

## Consequences
- **Positive**: Fast scan of monthly invest cashflow by currency.
- **Negative**: Separate glass panel later merged into table footer by 027.
