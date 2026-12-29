# Feature Specification: Native Record-One Expense

**Feature ID**: 083
**Created**: 2026-09-14
**Status**: Implemented

**Follow-on**: Native same-currency tank transfer and credit-card payoff are specified in [084](./084-native-transfer-payoff.md). This 083 document remains the cash-record slice. Where a sentence below says native cannot transfer, 084 supersedes it.

## 1. Overview & Requirements

### Context
After first-party login, the Expo client shows a personal overview, can record one cash expense or income, and lists the latest 20 cash rows. It does not do shared books, investments, loans, schedules, edits, deletes, or registration. Transfers and card payoff are out of this slice; they are 084.

### Functional Requirements
- **FR-001**: Signed-in home shows nickname, sign-out, net worth, month income, month expense, and recent personal cash rows.
- **FR-002**: Those numbers use the same definition and the same account data as the web dashboard. The phone does not recompute them.
- **FR-003**: One personal cash expense or income. After save, it is first in recent; month totals and the chosen tank’s currency balance update. Tank balance matches the web waterline projection (no loan, no shared equity inside one tank).
- **FR-004**: Direction, date (default device today, editable, not empty), matching category, payable tank, and a positive amount. Note optional.
- **FR-005**: Currency follows the tank. No hand-typed rate. Foreign rate is locked from the existing rate table (TWD = 1; missing rate rejects).
- **FR-006**: The row is a personal cash transaction so the next web personal sync shows it. Not a shared-ledger line. Does not change shared books, loans, or schedules.
- **FR-007**: No payable tank or no category for that direction disables save and says to set them up on the web. Native does not create tanks or categories.
- **FR-008**: First load shows waiting, never a fake zero. First-load failure shows retry, not an empty ledger. Refresh failure after a successful load keeps the previous snapshot and marks it stale.
- **FR-009**: Save failure keeps the draft, does not add a recent row, and shows the error. Save in progress ignores a second submit.
- **FR-010**: Sign-out or a rejected session leaves the overview and clears it. Web login for the same account is unchanged.
- **FR-011**: Recent list for this slice is cash expense/income only, newest first, max 20. Month is the device calendar month. No trades, loan debits, schedule rows, or shared-ledger lines. Personal transfers/payoffs on recent are 084.
- **FR-012**: No native registration, password reset, biometrics, edit, delete, receipt, search, budget, shared book, investment, loan, or schedule. Transfer and card payoff are not in 083; see 084.
- **FR-013**: Web bookkeeping, dashboard, and login rules stay the same.
- **FR-014**: Living docs for this slice say native can overview + record one cash entry + recent cash rows. After 084 they also say transfer + card payoff. Still cannot do shared, investment, loans, schedules, or registration.
- **FR-015**: Native does not embed web UI and does not import `@/`. Session rules from 080 stay.

### Success Criteria
- A person with a payable tank and an expense category can record one expense and see it in recent (SC-001).
- The next web personal sync shows the same date, amount, category, tank, and note (SC-002).
- Expense lowers that tank and raises month expense; income does the reverse, using the web formula (SC-003).
- Failed first load is not a zero net worth; a failed save is not in recent (SC-004).
- No payable tank cannot save, and the screen says to set it up on the web (SC-005).
- After sign-out or an expired session, the previous overview is gone (SC-006).
- Home has no shared, investment, loan, schedule, edit, or delete (SC-007). Transfer and card payoff are 084, not this slice.
- Existing web typecheck and tests still pass (SC-008).

## 2. Data Model
No new tables. Write one existing `transactions` row: client UUID, session `user_id`, `kind=cash`, `dest_funding_id` null, expense negative / income positive, currency from the tank, server-locked `exchange_rate`, optional note. Same user+id and same payload returns the row; same id with different payload is 409 and does not overwrite.

Read model is not stored on the device. `net_worth_twd` = asset tanks TWD + personal holdings market TWD + member shared-book equity TWD (open books only; no loan subtraction). `tanks[].balance` is that tank’s currency waterline. For 083, `recent` is at most 20 non-deleted cash expense/income rows, excluding `loantx-*` and month-stat exclusions (group「系統」 or category「初始化」). Including personal transfers/payoffs on recent is 084.

## 3. API Contracts
Bearer session (`Authorization: Bearer`), not MCP OAuth.

- `GET /api/native/home?month=YYYY-MM` — overview, categories split by direction, payable tanks with `balance`, recent rows with positive `amount` plus `direction`. Missing or invalid month is 400. Empty account is zeros and empty arrays, not an error.
- `POST /api/native/transactions` — body `id`, `direction`, `date`, `category_id`, `source_funding_id`, positive `amount`, optional `description`. Forbidden keys: `dest_funding_id`, `exchange_rate`, `position_id`, `quantity`. 200 includes signed stored amount. 400 `{ "error" }` does not write. 409 on id clash. Does not change `GET`/`POST /api/sync`.

## 4. Architecture & ADR Link
Server computes the snapshot and the insert. The phone only renders and submits. Code: `apps/web/functions/lib/nativeHome.ts`, `apps/web/functions/api/native/home.ts`, `apps/web/functions/api/native/transactions.ts`, `apps/mobile/lib/home/HomeScreen.tsx`, `apps/mobile/lib/home/api.ts`.

Pin the Expo client to the SDK 57 set: React 19.2.3 and React Native 0.86.3. Do not bump React Native to 0.87 while Expo Metro still loads `react-native/rn-get-polyfills` — that subpath was removed in 0.87 and the iOS bundle fails. Safe area uses `react-native-safe-area-context` (~5.7.0, wrapped in `SafeAreaProvider`), not React Native’s deprecated `SafeAreaView`.

Local Pages dev pins `--proxy 5173` and Vite `--port 5173 --strictPort`. Wrangler otherwise shells out to `wmic` to discover the Vite port; this Windows image has no `wmic`, so auto-detect fails and the dev server exits.

- **ADR**: See [ADR 083: Native Record-One Expense](../docs/adr/083-native-record-expense.md)
