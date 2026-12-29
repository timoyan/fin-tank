# Living Spec 165: Internationalization Phase 2 — Dashboard & Personal Ledger

**Status**: Converged (2026-12-29)  
**ADR**: [`docs/adr/165-i18n-dashboard-personal-ledger.md`](../docs/adr/165-i18n-dashboard-personal-ledger.md)

## 1. Overview & Requirements

Extends Fin Tank's bilingual (`en` + `zh-TW`) coverage to the core personal finance workspaces while preserving on-demand lazy chunk loading, zero D1/sync mutations on locale switch, and 100% automated translation parity.

- **New Feature Namespaces (`en` + `zh-TW`)**:
  - `dashboard`: `/dashboard` overview workspace (`DashboardWorkspace`, `RecentTxList`, `dashboardMonthCashRows`, `useDashboardWorkspace`).
  - `ledger`: `/personal` workspace (`PersonalLayout`), transaction list (`TransactionListPanel`, `Filters`, `Actions`, `Rows`, `ComposeHost`, `useTransactionListWorkspace`, `useTransactionListRemote`, `useTransactionListCompose`), and add/edit transaction workflow (`TransactionDrawer`, `TransactionDrawerForm`, `TransactionRelatedList`).
  - `tanks`: Tank summaries (`TankSummary`, `TankSummaryNetWorthCard`, `TankSummaryBankSection`, `TankMetaRow`), `TankMonthlyDetailsDialog`, bank bill dialogs (`BankBillPayDialog`, `BankBillPayForm`, `BankBillHistoryDialog`), funding/accounts settings (`FundingManager`, `BanksPanel`, `OtherFundingPanel`, institution/child forms, overflow/add menus), tank type manager (`TankTypeManager`, `TankTypeForm`), and category management (`CategoryManagerHeader`, `CategoryGroupsPanel`, `CategoryMigrateDialog`).
  - `report`: Month Report (`MonthReportDrawer`, `LedgerPanel`, `useMonthReportWorkspace`, `buildDynamicGroupsConfig`, `cashflowChartData`, `personalInvestMonthStats`, `LedgerToolbar`, `LedgerTable`, `MobileLedgerCards`, `MonthReportTableLayout`, `MonthReportTabPanels`, `MonthCashflowDashboard`, `CashflowBarChart`, `ExpenseBreakdownBar`, `SavingsBreakdownDetails`, `SpendCalendarGrid`, `BillPaymentStatsSection`, `MobileBankCards`, `InvestmentStatsTable`, `MobileInvestCards`, `DividendReportPanel`/`CalendarChart`/`CoverageCard`/`InstrumentBreakdown`, and `NetWorthHistoryPanel`/`TimelineChart`/`AllocationChart`/`SnapshotForm`/`SnapshotList`).
- **Shared Synchronous Display Keys (`common.json`)**:
  - Built-in default tank types (`tankTypes.{cash,credit_card,cashShort,creditCardShort}`) and funding kinds (`fundingKinds.{bank_account,credit_card,cash,other}`).
  - Shared category selector labels (`categories.*`), spend calendar weekdays/nav (`calendar.*`), and card last-4 validation (`validation.cardLast4`).
- **Read-Only Default Tank Type Mapping**: Unmodified default `cash` (`現金水箱`) and `credit_card` (`信用卡水箱`) tank types render in the active locale via UI-layer helpers without mutating stored records or triggering sync writes; user-renamed tank types and all user-authored names remain verbatim.
- **Out of Scope (Deferred to Phases 3–5)**: Personal portfolio/loans/schedules/retirement/command palette/CSV (Phase 3), shared ledgers & portfolio books (Phase 4), AI Chat/OAuth/backend emails & API error codes (Phase 5).

## 2. Data Model

Client-only localization state (zero D1 schema or backend API changes):

- `I18nNamespace = "common" | "auth" | "shell" | "dashboard" | "ledger" | "tanks" | "report"`.
- Persisted `TankTypeDefinition` records remain unchanged; display mapping is strictly read-only at render/format time.

## 3. Module & CLI Contracts

- **`@/shared/i18n`**: `I18N_NAMESPACES` and `CATALOG_LOADERS` cover all 7 namespaces × 2 locales (`en`, `zh-TW`) with explicit Vite dynamic `import()` thunks.
- **`@/shared/model/finance/tankTypes`**: Exports `getTankTypeDisplayName` and `getFundingKindDisplayName`; `tankTypeLabel` and `formatTankLabel` (plus `formatFundingLabel` and `buildFundingSelectGroups` in `fundingKinds.ts`) delegate to them.
- **`@/entities/category`**: `formatCategoryLabel`, `buildPersonalCategorySelectGroups`, and `PersonalCategorySelect` resolve localized prefixes/labels reactively on locale switch.
- **`yarn check:i18n`**: Verifies 100% file, leaf-key, non-empty value, and `{{placeholder}}` parity across all 2 locales × 7 namespaces.

## 4. Architecture & Verification

- Follows FSD boundaries (`yarn fallow:boundaries` PASS) and Constitution VI (`yarn check:colors --strict` PASS, zero Tailwind utilities).
- Verified via `yarn check:i18n`, `biome check --error-on-warnings .` (1,138 files, 0 errors), `yarn typecheck`, full Vitest suite (343/343 test files, 2,178/2,178 tests including new bilingual suites `tankTypes.i18n.test.ts`, `DashboardI18n.test.tsx`, `TransactionDrawerI18n.test.tsx`, `TransactionListRowsI18n.test.tsx`, `TanksAndCategoriesI18n.test.tsx`, `MonthReportI18n.test.tsx`), and `yarn build` (separate hashed locale/namespace chunks).
- See [ADR 165](../docs/adr/165-i18n-dashboard-personal-ledger.md) for architectural decisions and trade-offs.
