# ADR 161: Frontend Shell Performance & Runtime Resilience

- **Status**: Accepted
- **Date**: 2026-12-27
- **Living Spec**: [`specs/161-react-shell-perf-resilience.md`](../../specs/161-react-shell-perf-resilience.md)

## Context

1. `AuthenticatedApp` (`apps/web/src/app/App.tsx`) subscribed to all 26 slices of `useFinanceStore` via `useShallow` and passed the combined `state` object inside an unmemoized `AppContextProps` value to `AppProvider`. Every financial mutation or `last_sync_time` update re-rendered `AuthenticatedApp` and all 47 `AppContext` subscribers (23 `useApp()` + 24 `useOptionalAppUser()` / `useCatalogSessionEnabled()`), even though only 3 files (`MorePage`, `AppHeader`, `AuthenticatedShell`) read `state`. Additionally, `useClientSyncRhythm` subscribed to `s.rates.updated_at` in render inside `AuthenticatedApp` solely for an effect check.
2. No React `ErrorBoundary` wrapped the SPA root, so any render error left users with a blank screen.
3. `AuthenticatedShell` and `MobileLayout` were eagerly imported in `App.tsx`, bundling both desktop and mobile shells into the initial entry chunk even for unauthenticated routes (`/login`, `/oauth/authorize`, `/reset-password`, `/verify-email`).
4. `isMobile` listened to continuous `window.addEventListener("resize")`, recalculating on every resize frame rather than only at the `768px` breakpoint.

## Decisions

1. **Remove `state` from `AppContextProps` and memoize `contextValue`**:
   - Dropped `state: SystemState` from `AppContextProps` (`apps/web/src/shared/model/appContext.tsx`) and wrapped `contextValue` in `useMemo` in `AuthenticatedApp`.
   - Migrated the 3 remaining consumers to narrow, mount-scoped Zustand selectors:
     - `MorePage` (`MoreRatesTab` reads `useFinanceStore((s) => s.rates)` only when `moreTab === "rates"`).
     - `AppHeader` (`AppHeaderExchangeRateDrawer` reads `useFinanceStore((s) => s.rates)` only when `isRatesOpen` is true).
     - `AuthenticatedShell` (`ConnectedCommandPalette` reads `transactions`, `categories`, `fundingLocations` via `useShallow` and unmounts when `!paletteOpen`, returning the shell to minimal subscriptions while keeping the lazy chunk cached).
   - Changed `useClientSyncRhythm` to read `useFinanceStore.getState().rates.updated_at` inside its `useEffect` instead of subscribing during render.
2. **Root `AppErrorBoundary` inside `<BrowserRouter>`**:
   - Added zero-dependency `apps/web/src/app/AppErrorBoundary.tsx` wrapping `<App />` inside `<BrowserRouter>` in `main.tsx`.
   - Uses a functional wrapper passing `useNavigate()` and `resetKey = pathname + search` to an inner React class ErrorBoundary so 「回到總覽」 resets error state and navigates cleanly to `/dashboard` (`replace: true`, clearing any broken query string), while 「重新載入」 triggers a clean page reload.
   - Styled with Daily Desk `--ft-*` tokens (`--ft-page-bg`, `--ft-surface`, `--ft-accent`, `--ft-on-rail`), safe-area-inset padding, and a `height: 100%; overflow-y: auto` viewport shell with `flex-shrink: 0; margin: auto` card so recovery remains scrollable inside `#root`'s fixed `100dvh`.
3. **Lazy-load workspace shells (`AuthenticatedShell`, `MobileLayout`)**:
   - Converted both static imports in `App.tsx` to `React.lazy(...)`, emitting separate `authenticated-shell-*.js` and `mobile-shell-*.js` deferred chunks.
4. **Breakpoint-only `matchMedia` listener**:
   - Replaced `window.addEventListener("resize")` with `window.matchMedia("(max-width: 767px)")` `change` events (with `window.innerWidth < 768` fallback when `matchMedia` is unavailable).

## Consequences

- Mutating financial data in Zustand causes 0 re-renders in `AuthenticatedApp` and session-only `AppContext` consumers.
- Unexpected rendering errors recover gracefully without blank screens on both desktop and narrow mobile viewports.
- Unauthenticated and single-device initial loads no longer parse unused workspace shell bundles.
- No backend API, D1 schema, or FSD boundary changes; single Zustand store invariant (Constitution II) and Daily Desk token rules (Constitution VI) preserved.
