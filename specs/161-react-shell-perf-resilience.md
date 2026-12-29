# 161: Frontend Shell Performance & Runtime Resilience

**Status**: Converged  
**ADR**: [`docs/adr/161-react-shell-perf-resilience.md`](../docs/adr/161-react-shell-perf-resilience.md)

## 1. Overview & Requirements

Eliminates cascading top-level React re-renders on financial store mutations, adds root-level runtime error recovery, defers desktop/mobile workspace shell bundles, and switches viewport breakpoint detection to threshold-only media query events.

- **Context Decoupling & Stability**: `AppContextProps` (`apps/web/src/shared/model/appContext.tsx`) exposes only session, connectivity, viewport, and sync-control concerns (`isTouch`, `isMobile`, `isOnline`, `wsLive`, `syncStatus`, `triggerSync`, `user`, `logout`). `AuthenticatedApp` memoizes `contextValue` and does not subscribe to `useFinanceStore`. `useClientSyncRhythm` reads `rates.updated_at` via `useFinanceStore.getState()` inside its effect.
- **Narrow Store Subscriptions**:
  - `MorePage` reads `rates` only when the `rates` tab is active (`MoreRatesTab`).
  - `AppHeader` reads `rates` only while the exchange rate drawer is open (`AppHeaderExchangeRateDrawer`).
  - `AuthenticatedShell` reads `transactions`, `categories`, and `fundingLocations` inside `ConnectedCommandPalette` only while `paletteOpen` is true (unmounts on close).
- **Root Runtime Error Recovery**: `AppErrorBoundary` (`apps/web/src/app/AppErrorBoundary.tsx`) wraps `<App />` inside `<BrowserRouter>` in `apps/web/src/app/main.tsx`, rendering a Daily Desk–styled, safe-area-aware, scrollable recovery card (`role="alert"`) with 「回到總覽」 (resets boundary using `pathname + search` reset key and navigates to `/dashboard` with `replace: true`) and 「重新載入」 (`window.location.reload()`), both `>= 44px` tall.
- **Lazy Workspace Shells & Breakpoint Detection**: `AuthenticatedShell` and `MobileLayout` are `React.lazy`-loaded into separate deferred chunks (`authenticated-shell-*.js`, `mobile-shell-*.js`). `isMobile` subscribes to `window.matchMedia("(max-width: 767px)")` `change` events (with `window.innerWidth < 768` fallback) rather than continuous `resize` events.

## 2. Data Model

No D1 tables, API contracts, or persisted storage formats changed. Only the in-memory `AppContextProps` TypeScript interface removed the legacy `state: SystemState` field.

## 3. Verification

- `AppErrorBoundary.test.tsx`: error catch, Chinese recovery UI, `/dashboard` direct error recovery and non-looping re-catch, `/dashboard?broken=1` query-string clearing, and reload callback.
- `App.shell.test.tsx`: render isolation (`0` re-renders in `useApp()` consumer on unrelated `useFinanceStore` mutations), `matchMedia("(max-width: 767px)")` breakpoint switching ignoring non-crossing `resize` events, and lazy desktop/mobile shell rendering.
- Production build (`apps/web/dist/assets/`): emits separate `authenticated-shell-*.js` and `mobile-shell-*.js` chunks.
