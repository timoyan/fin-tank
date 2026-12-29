# Feature Specification: Native tank transfer and card payoff

**Feature ID**: 084
**Created**: 2026-09-15
**Status**: Implemented

## 1. Overview & Requirements

### Context
After first-party login and 083 cash record, the Expo home screen can move a positive amount between two personal tanks of the same currency, or pay a personal credit card from a payable non-card tank. It still does not do shared books, investments, loans, schedules, bill leftover expense, edits, deletes, or registration.

### Functional Requirements
- **FR-001**: Signed-in native home lets the person start a personal tank transfer and a personal credit-card payoff, in addition to the 083 cash form.
- **FR-002**: A regular transfer uses two different payable non-card tanks of the same currency. Amount is positive. Date defaults to the device today, is editable, and is not empty. Note is optional.
- **FR-003**: A payoff uses a payable non-card source and a credit-card destination of the same currency. Amount, date, and optional note follow FR-002.
- **FR-004**: After a successful save, home refreshes from the server snapshot. Tank waterlines match the web personal waterline (no loan, no shared equity inside one tank). Transfers do not count as month income or expense.
- **FR-005**: The written row is a personal transfer so the next web personal sync shows it. Not a shared-ledger line, investment trade, loan debit, or schedule catch-up.
- **FR-006**: Recent includes 083 cash plus personal transfers/payoffs, newest first, max 20. Still excludes shared-ledger lines, trades, loan debits, and schedule rows.
- **FR-007**: Native does not create tanks, categories, or cards. Missing eligible tanks disables save and says to set them up on the web.
- **FR-008**: Native does not run web “pay credit-card bill” reconciliation. Payoff is only the move of money onto the card.
- **FR-009**: Native does not do registration, password reset, biometrics, cash edit/delete, receipt, search, budget, shared books, investments, loans, or schedules. 083 cash create stays.
- **FR-010**: First load shows waiting, never a fake zero. First-load failure shows retry. Refresh failure after a successful load keeps the previous snapshot and marks it stale. Save failure keeps the draft and does not add a recent row. Save in progress ignores a second submit.
- **FR-011**: Sign-out or a rejected session leaves the overview and clears it. Web login is unchanged.
- **FR-012**: Native does not embed web UI and does not import `@/`. Session rules from 080 stay.
- **FR-013**: Living docs say native can overview + record cash + transfer + card payoff + recent rows, and still cannot do shared, investment, loans, schedules, or registration.

### Success Criteria
- Two same-currency payable non-card tanks: one transfer updates both waterlines and recent without opening the web (SC-001).
- Payable non-card tank plus same-currency card: one payoff updates waterlines and recent like the web payoff (SC-002).
- Next web personal sync shows the same date, amount, source, destination, and note (SC-003).
- Month income and expense do not change because of a transfer or payoff (SC-004).
- Failed first load is not a zero net worth; a failed save is not in recent (SC-005).
- Regular transfer to a credit card cannot be saved; the person is directed to payoff (SC-006).
- Cross-currency, same-tank, zero amount, and credit-card-as-source cannot be saved (SC-007).
- Home has no shared, investment, loan, schedule, cash edit/delete, or registration (SC-008).
- Existing web typecheck and related tests still pass (SC-009).

## 2. Data Model
No new tables. One existing personal `transactions` row per save.

| Field | Transfer | Payoff |
|-------|----------|--------|
| `id` | Client UUID | Client UUID |
| `amount` | Positive | Positive |
| `source_funding_id` | Payable non-card | Payable non-card |
| `dest_funding_id` | Payable non-card, ≠ source, same currency | Credit card, same currency |
| `category_id` | `system-transfer` | `system-payoff` |
| `description` | Optional; default `資金調撥` | Optional; default `一鍵結清負債` |
| `currency` | Source tank | Source tank |
| `exchange_rate` | 1 | 1 |
| `kind` | `cash` | `cash` |

Same user+id + same payload → 200 existing row. Same id + different payload → 409, no overwrite.

Home `recent[]` adds `entry` (`cash` \| `transfer` \| `payoff`) and `dest_tank_name` (empty for cash). `tanks[]` stays payable locations with `kind` and `balance`. Client filters dest by intent.

## 3. API Contracts
Bearer session (`Authorization: Bearer`), same as 083.

- `GET /api/native/home?month=YYYY-MM` — recent items include `entry`, `dest_tank_name`. Cash: `entry=cash`. Transfer/payoff: positive `amount`, source `tank_name`, dest `dest_tank_name`. UI must not treat transfer/payoff as month expense.
- `POST /api/native/transfers` — body `id`, `intent` (`transfer` \| `payoff`), `date`, `source_funding_id`, `dest_funding_id`, positive `amount`, optional `description`. Forbidden keys: `exchange_rate`, `position_id`, `quantity`, `category_id`, `direction`. 200 returns id, amount, currency, source, dest. 400 `{ "error" }` does not write. 409 on id clash. Does not change `GET`/`POST /api/sync`. Cash stays on `POST /api/native/transactions`.

## 4. Architecture & ADR Link
Server computes the snapshot and the insert. The phone only renders and submits. Code: `apps/web/functions/lib/nativeHome.ts`, `apps/web/functions/lib/mcp/createTransaction.ts` (`isTransferEligiblePair` / `isPayoffEligiblePair`), `apps/web/functions/api/native/transfers.ts`, `apps/mobile/lib/home/HomeScreen.tsx`, `apps/mobile/lib/home/api.ts`.

Expo pin unchanged from 083 (React 19.2.3, React Native 0.86.3).

- **ADR**: See [ADR 084: Native tank transfer and card payoff](../docs/adr/084-native-transfer-payoff.md)
