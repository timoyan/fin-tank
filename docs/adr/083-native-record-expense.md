# ADR 083: Native Record-One Expense

**Date**: 2026-09-14
**Status**: Accepted

## Context
After first-party native login (080), the Expo client only showed identity. The next slice is one personal cash expense or income plus the same overview numbers as the web dashboard. The phone must not import web slices (`@/`), must not grow a second finance store, and must not use MCP OAuth.

`getPersonalSnapshot` was rejected: it omits shared-book equity, caps recent rows at 10, forces an Asia/Taipei month, and requires MCP OAuth. Copying Zustand onto React Native was rejected because net worth would drift from `getPersonalNetWorthTwd`.

## Decision
1. **Server computes the snapshot.** `GET /api/native/home?month=YYYY-MM` returns net worth, month income/expense, payable tanks with currency balances, categories, and up to 20 recent cash rows. Net worth is asset tanks in TWD + personal holdings market TWD + the member’s open shared-book equity TWD. Loans are not subtracted. Shared equity is not stuffed into one tank.
2. **Device calendar, not Taipei.** The client sends the local `YYYY-MM`. The server does not force Asia/Taipei.
3. **Write is one D1 row, not a sync envelope.** `POST /api/native/transactions` inserts existing `transactions` (`kind=cash`, `dest_funding_id` null) so `GET /api/sync?scope=personal` sees it. The client sends a UUID and a positive amount; the server stores expense as negative and income as positive, and locks the rate (TWD = 1; foreign rate from D1; missing rate rejects; the user does not type a rate). Same id and payload returns the existing row; same id with a different payload returns 409 and does not overwrite.
4. **No offline ledger.** The overview JSON is not written to SecureStore. A failed refresh after a successful load keeps the in-memory snapshot and marks it stale. The first load never shows a false zero.
5. **Stay on the Expo SDK 57 runtime.** The client pins React 19.2.3 and React Native 0.86.3. React Native 0.87 removed `react-native/rn-get-polyfills`; Expo Metro still requires that file, so a newer React Native breaks the iOS bundle. Safe area insets come from `react-native-safe-area-context` (~5.7.0) behind `SafeAreaProvider`, not from React Native’s deprecated `SafeAreaView`.
6. **Local Pages dev does not probe Vite with `wmic`.** `apps/web` `dev` and `dev:lan` pass `--proxy 5173` and start Vite with `--port 5173 --strictPort`. Without that, Wrangler calls `wmic` to find the proxy port; a Windows image without `wmic` exits before `:8788` is up.

## Consequences
- **Positive**: Native numbers match the web dashboard formula, and the web personal pull sees the same row without a second sync channel or schema change. The Expo Go bundle stays on the SDK-tested runtime.
- **Negative**: Recording needs the network. Shared books, investments, loans, schedules, transfers, and edits stay on the web. A React Native bump must wait until Expo Metro no longer imports `rn-get-polyfills`. Local Vite must stay on port 5173.
