# ADR 166: Internationalization Phase 3 — Portfolio, Loans, Schedules, Retirement, Command Palette & CSV Export

- **Status**: Accepted (2026-12-30)
- **Living Spec**: [`specs/166-i18n-portfolio-loans-schedules-retirement.md`](../../specs/166-i18n-portfolio-loans-schedules-retirement.md)
- **Builds On**: [`ADR 164`](./164-i18n-foundation-auth-shell.md), [`ADR 165`](./165-i18n-dashboard-personal-ledger.md)

## Context

Phases 1 and 2 (`ADR 164`, `ADR 165`) established two-level lazy-loaded `i18next` catalogs (`common`, `auth`, `shell`, `dashboard`, `ledger`, `tanks`, `report`). Phase 3 needed to localize the remaining personal-finance workspaces and productivity tools—Personal Portfolio, Personal Loans, Recurring Schedules, Retirement Plan, Command Palette, and Personal CSV Export—without inflating initial route bundles, breaking existing Chinese tests, or mutating persisted D1/localStorage records.

## Decisions

### 1. Five Cohesive Feature Namespaces (`portfolio`, `loans`, `schedules`, `retirement`, `tools`)
- **Decision**: Extend `I18nNamespace` in `apps/web/src/shared/i18n/config.ts` and explicit Vite dynamic `import()` thunks in `i18n.ts` with 5 new namespaces (`portfolio`, `loans`, `schedules`, `retirement`, `tools`), emitting 10 additional hashed JS chunks (5 × `en`, 5 × `zh-TW`).
- **Trade-off**: Keeps `/dashboard` and `/personal` free of `/schedule` and `/retirement` translation strings, while grouping compact personal utilities (`command-palette` + `export-csv`) into `tools` instead of fragmenting into micro-chunks or bloating `shell`.

### 2. Pure-Helper Translate Injection & `t`-Scoped Memoization
- **Decision**: Non-React helpers (`buildLoanCashflowSchedule`, `filterCommands`, `searchTransactions`, `formatScheduleMeta`, `scheduleCreateValidation`) accept an optional `translate` / `t` function (defaulting to `i18n.t`) while React callers pass `t` from `useTranslation(...)` and include `t` in `useMemo` dependency arrays.
- **Trade-off**: Guarantees genuine live locale reactivity (verified in RTL tests without manual `rerender()`) while keeping Biome's `useExhaustiveDependencies` rule 100% satisfied without suppression comments.

### 3. Bidirectional Command Palette Search
- **Decision**: Keep bilingual (`en` + `zh-TW`) `keywords` in `apps/web/src/features/command-palette/model/commands.ts` and match against both the active locale's translated title/subtitle and `lng: "en"` title/subtitle.
- **Trade-off**: Ensures users in `zh-TW` can search by English command titles (e.g. `"record transaction"`) and users in `en` can search by Traditional Chinese keywords seamlessly.

### 4. UI-Layer Mapping for Persisted/Engine Labels & Frontend CSV Boundary
- **Decision**: Keep `loanDetail.ts` (`listLoanDetailTimeline`) and backend `/api/export/csv` headers/payloads untouched; map `row.kind` via `t("timelineKinds." + row.kind, { defaultValue: row.label })` in `LoanDetailView.tsx` and localize only client-side CSV UI/fallback/step-up messages in Phase 3 (deferring backend CSV/API error localization to Phase 5).
- **Trade-off**: Zero backend or D1 schema/sync churn while achieving 100% bilingual UI coverage across all Phase 3 screens.

## Consequences

- `yarn check:i18n` now guards 2 locales × 12 namespaces = 24 catalogs automatically.
- `yarn build` emits separate hashed chunks for `portfolio`, `loans`, `schedules`, `retirement`, and `tools` per locale.
- Remaining domains (Phase 4: Shared Ledgers & Portfolio Books; Phase 5: AI Chat, OAuth/MCP & Backend) follow the exact same namespace extension pattern.
