# Living Spec 166: Internationalization Phase 3 — Portfolio, Loans, Schedules, Retirement, Command Palette & CSV Export

**Status**: Converged (2026-12-30)  
**ADR**: [`docs/adr/166-i18n-portfolio-loans-schedules-retirement.md`](../docs/adr/166-i18n-portfolio-loans-schedules-retirement.md)

## 1. Overview & Requirements

Extends Fin Tank's bilingual (`en` + `zh-TW`) coverage to the remaining personal-finance domain workspaces and personal productivity tools while preserving on-demand lazy chunk loading, verbatim user-authored names, zero D1/sync mutations on locale switch, and 100% automated translation parity.

- **New Feature Namespaces (`en` + `zh-TW`)**:
  - `portfolio`: Personal investment portfolio (`PersonalPortfolioPanel`, `PositionDetailDialog`, `usePersonalPortfolioWorkspace`, `PortfolioAddInstrumentForm`, `PortfolioBuyForm`, `PortfolioSellForm`, `PortfolioDividendForm`, `PortfolioUpdatePriceForm`, `PortfolioSyncDataSourceForm`).
  - `loans`: Personal loans (`LoansPanel`, `LoanWorkspaceDialog`, `LoanCreateForm`, `LoanDetailView` including `LoanTimelinePanel` via `timelineKinds.*`, `LoanManagePanel`).
  - `schedules`: Recurring schedules (`/schedule` `SchedulePage`, `ScheduleLayout`, `ScheduleWorkspace`, `ScheduleRulesPanel`, `ScheduleList`, `ScheduleMonthCalendar`, `ScheduleCreateForm` + all 4 wizard steps, `formatScheduleMeta`, `scheduleCreateValidation`).
  - `retirement`: Retirement planning (`/retirement` `RetirementPage`, `RetirementLayout`, `RetirementKpiStrip`, `AssetPoolSection`, `ExternalAssetForm`, `TaiwanPensionsSection`, `ParamsAndEventsSection`, `CashflowEventForm`, `DividendCoverageSummaryCard`, `RetirementTrajectoryChart`, `RetirementYearTable`, `loanCashflow`, `useRetirementWorkspace`).
  - `tools`: Global Command Palette (`CommandPalette`, `commands.ts` with bidirectional `en` + `zh-TW` keyword/title search) and Personal CSV Export (`CsvExportSection`, `exportCsvClient.ts` client fallback & step-up prompts).
- **Live Reactivity & Data Integrity**: Switching locales updates all memoized labels, calendars, Recharts tooltips/legends, skipped-loan reasons, and command palette results immediately without page reload or manual rerender, and never mutates persisted entities or triggers cloud sync writes. User-authored names (instruments, symbols, loans, schedule titles, external assets, cashflow events, transaction memos) render verbatim.
- **Out of Scope (Deferred to Phases 4–5)**: Shared ledgers & shared portfolio books (Phase 4), AI Chat, OAuth consent, transactional emails, backend CSV column headers, and backend API error-code mapping (Phase 5).

## 2. Data Model

Client-only localization state (zero D1 schema or backend API changes):

- `I18nNamespace = "common" | "auth" | "shell" | "dashboard" | "ledger" | "tanks" | "report" | "portfolio" | "loans" | "schedules" | "retirement" | "tools"`.

## 3. Module & CLI Contracts

- **`@/shared/i18n`**: `I18N_NAMESPACES` and `CATALOG_LOADERS` cover all 12 namespaces × 2 locales (`en`, `zh-TW`) = 24 catalogs with explicit Vite dynamic `import()` thunks.
- **`apps/web/src/test/{setup,setup-node}.ts`**: Synchronously preload all 12 namespaces for both locales (defaulting to `zh-TW` in `beforeEach` for backward compatibility with existing tests).
- **`yarn check:i18n`**: Enforces 100% file, flattened leaf-key, non-empty value, and `{{placeholder}}` parity across all 2 locales × 12 namespaces.

## 4. Architecture & Verification

- Follows FSD boundaries (`yarn fallow:boundaries` PASS) and Constitution VI (`yarn check:colors --strict` PASS, zero Tailwind utilities).
- Verified via `yarn check:i18n`, `biome check --error-on-warnings .` (1,153 files, 0 errors/warnings), `yarn typecheck`, Vitest (38/38 Phase 3 & i18n test files, 195/195 tests including 6 new bilingual RTL suites proving live locale reactivity without manual `rerender()`), `yarn build` (10 new separate hashed locale chunks), and `project-reviewer` sign-off (0 Blocking / 0 Suggestion / 0 Nit).
- See [ADR 166](../docs/adr/166-i18n-portfolio-loans-schedules-retirement.md) for architectural decisions and trade-offs.
