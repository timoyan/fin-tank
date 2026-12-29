# ADR 165: Internationalization Phase 2 — Dashboard & Personal Ledger

- **Status**: Accepted (2026-12-29)
- **Living Spec**: [`specs/165-i18n-dashboard-personal-ledger.md`](../../specs/165-i18n-dashboard-personal-ledger.md)
- **Builds On**: [`ADR 164`](./164-i18n-foundation-auth-shell.md)

## Context

Phase 1 (Spec `164`) established `i18next` + `react-i18next` with two-level lazy loading (`locales/<lang>/<ns>.json`) for `common`, `auth`, and `shell`. Phase 2 needed to localize the core daily personal-finance surfaces (`/dashboard`, `/personal`, transaction list, add/edit transaction drawer, tanks/bank bills/accounts/categories, and Month Report) while preserving zero initial bundle bloat, zero D1/LWW sync mutations on language switch, and backward compatibility with existing tests and user-renamed entities.

## Decisions

### 1. Four Cohesive Feature Namespaces (`dashboard`, `ledger`, `tanks`, `report`)
- **Decision**: Extend `I18nNamespace` in `apps/web/src/shared/i18n/config.ts` and explicit Vite dynamic `import()` map in `i18n.ts` with 4 new namespaces (`dashboard`, `ledger`, `tanks`, `report`), producing 8 additional hashed JS chunks (4 × `en`, 4 × `zh-TW`).
- **Trade-off**: Keeps `/login` and `/dashboard` free of Month Report (~25 components) and settings management strings without over-fragmenting into dozens of tiny requests.

### 2. Read-Only UI Display Mapping for Default Tank Types & Funding Kinds in `common.json`
- **Decision**: Place the 8 shared display keys (`tankTypes.{cash,credit_card,cashShort,creditCardShort}`, `fundingKinds.{bank_account,credit_card,cash,other}`) in `common.json` (synchronously preloaded at boot) and implement pure read-only helpers `getTankTypeDisplayName` and `getFundingKindDisplayName` in `apps/web/src/shared/model/finance/tankTypes.ts` (consumed by `tankTypeLabel`, `formatTankLabel`, `formatFundingLabel`, and `buildFundingSelectGroups`).
- **Behavior**: Unmodified built-in defaults (`id === "cash"` with `""` or `"現金水箱"`; `id === "credit_card"` with `""` or `"信用卡水箱"`) render in the active locale; any user-renamed tank type or custom name renders verbatim. Persisted Zustand/localStorage/D1 rows are never mutated.
- **Trade-off**: Adds ~250 bytes to `common.json` in exchange for synchronous, flash-free tank/funding formatting across every route and non-React helper without triggering cross-device LWW sync churn.

### 3. Live Locale Reactivity in Memoized Projections & Shared Entities
- **Decision**: Include `i18n.language` in `useMemo` dependency arrays wherever pure helpers compute localized labels (`useTransactionListWorkspace`, `PersonalCategorySelect`, `MonthCashflowDashboard`, `useMonthReportWorkspace`), and store shared category/calendar/validation strings (`categories.*`, `calendar.*`, `validation.cardLast4`) in `common.json`.
- **Trade-off**: Prevents stale chart/dropdown/table labels when switching locales live without forcing full page reloads.

### 4. Synchronous Test Preloading
- **Decision**: Preload `dashboard`, `ledger`, `tanks`, and `report` alongside Phase 1 catalogs in `apps/web/src/test/setup.ts` and `setup-node.ts` (`initAsync: false`, `beforeEach` resets to `zh-TW`), keeping all existing Chinese assertions intact while enabling bilingual (`en` + `zh-TW`) test suites.

## Consequences

- `yarn check:i18n` now guards 2 locales × 7 namespaces = 14 catalogs automatically.
- `yarn build` emits separate hashed chunks for `dashboard`, `ledger`, `tanks`, and `report` per locale.
- Remaining domains (Phases 3–5: Portfolio/Loans/Schedules/Retirement/Command Palette/CSV, Shared Ledgers/Portfolio Books, AI Chat/OAuth/Backend Emails & API Error Codes) follow the exact same namespace extension pattern.
