# ADR 084: Native tank transfer and card payoff

**Date**: 2026-09-15
**Status**: Accepted

## Context
083 already records one personal cash expense or income on Expo. The next slice is moving money between personal tanks and paying a personal credit card, using the same waterline rules as the web. The phone must not import `@/`, must not grow a second store, and must not run the web bill-reconciliation leftover-expense flow.

Folding transfer into `POST /api/native/transactions` was rejected: that route forbids `dest_funding_id` so a cash body cannot become a transfer by accident. A new `kind: transfer` was rejected: web sync and waterlines already treat dest-set `kind=cash` rows as transfers.

## Decision
1. **Separate write path.** `POST /api/native/transfers` with `intent: "transfer" | "payoff"`. Cash stays on `POST /api/native/transactions`.
2. **Same eligibility as the web.** Transfer uses `isTransferEligiblePair` (payable, not credit card, same currency). Payoff uses `isPayoffEligiblePair` (payable non-card source, credit-card dest, same currency). Stored row: positive amount, `dest_funding_id` set, `kind=cash`, `exchange_rate` 1, `category_id` `system-transfer` or `system-payoff`.
3. **Same home, extra actions.** `GET /api/native/home` recent includes cash plus personal transfers/payoffs (`entry`, `dest_tank_name`). Month income/expense stay 083 (system transfer/payoff already excluded). No extra screen stack.
4. **No bill reconciliation.** Payoff is the web one-tap card move, not `payCreditCardBill`.
5. **Expo pin unchanged.** React 19.2.3 / React Native 0.86.3 from 083.

## Consequences
- **Positive**: Native moves use the same D1 rows the web personal sync already understands. Cash create stays a tight guard.
- **Negative**: Recording still needs the network. Shared books, investments, loans, schedules, cash edit/delete, and statement leftover expense stay on the web.
