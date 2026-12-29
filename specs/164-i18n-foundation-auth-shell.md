# Living Spec 164: Internationalization Phase 1 — Foundation, Auth, and App Shell

**Status**: Converged (2026-12-29)  
**ADR**: [`docs/adr/164-i18n-foundation-auth-shell.md`](../docs/adr/164-i18n-foundation-auth-shell.md)

## 1. Overview & Requirements

Establishes Fin Tank's bilingual (`en` + `zh-TW`) foundation with two-level on-demand catalog loading (locale × namespace), locale-aware formatting helpers, automated CI key parity checks, language switchers across unauthenticated and authenticated surfaces, and complete Phase 1 bilingual coverage for Auth and App Shell.

- **Supported Locales**: `en` (`English`, default fallback) and `zh-TW` (`繁體中文`).
- **Detection Order**: `localStorage["ft-locale"]` → `navigator.languages` / `navigator.language` (`zh-TW`, `zh-Hant*`, `zh-HK`, `zh-MO` → `zh-TW`; `en*` → `en`; others → `en`) → `"en"`.
- **Persistence & DOM Sync**: Explicit switches persist to `localStorage["ft-locale"]` and immediately update UI copy, `<title>`, and `document.documentElement.lang` without a page reload.
- **Two-Level Lazy Loading**: Catalogs live at `apps/web/src/shared/i18n/locales/<locale>/<namespace>.json` (`common`, `auth`, `shell`) and compile into separate hashed Vite chunks loaded on demand; chunk-load failures preserve the current language without crashing.
- **Language Switcher Surfaces**:
  1. Login page header (`LanguageSwitcher` `compact`)
  2. Desktop left rail footer (`AppHeader` one-click `rail-language-toggle` in both expanded & collapsed states)
  3. Settings `general` tab (`GeneralSettingsTab` on desktop `/settings` and mobile `/more?tab=settings`; default landing tab remains `tanks`)
  4. Mobile `/more` account panel (`MoreAccountPanel`)
- **Phase 1 Localized Surfaces**: `LoginPage`, `OidcLoginButtons`, `PasskeyLoginButton`, `ResetPasswordPage`, `VerifyEmailPage`, `App` loading/banners (`useSessionBootstrap`, `useEmailChangeConfirmOnLoad`), `AppErrorBoundary`, `AppHeader`, `AuthenticatedShell`, `MobileLayout`, `MoreLayout`, `MorePage`, `MoreAccountPanel`, `WorkspaceDocumentTitle`, `SkipToMain`, `syncStatusLabel`, and `SettingsDrawer` outer frame/tabs.
- **Out of Scope (Deferred to Phases 2–5)**: Inner workspace domain panels (Dashboard, Personal ledger, Portfolio, Loans, Schedules, Retirement, Shared Ledgers/Portfolio Books, AI Chat, OAuth Consent, Settings inner business sub-tabs) and D1/API schema changes.

## 2. Data Model

Client-only state (zero D1 schema or backend API changes):

- `SupportedLocale = "en" | "zh-TW"` (`DEFAULT_LOCALE = "en"`, `LOCALE_STORAGE_KEY = "ft-locale"`).
- `I18nNamespace = "common" | "auth" | "shell"`.
- `SETTINGS_TABS` (`apps/web/src/shared/lib/uiQuery.ts`) extended with `"general"` while keeping `"tanks"` as the default landing tab.

## 3. Module & CLI Contracts

- **`@/shared/i18n`**: Exports `SUPPORTED_LOCALES`, `DEFAULT_LOCALE`, `LOCALE_STORAGE_KEY`, `LOCALE_LABELS`, `normalizeLocale`, `detectInitialLocale`, `getActiveLocale`, `initI18n`, `setLocale`, and locale-aware formatters (`formatNumber`, `formatCurrency`, `formatDate`, `formatDateTime`, `formatMonth`).
- **`@/shared/ui/LanguageSwitcher`**: Reusable `AppSelect`-backed selector (`variant?: "compact" | "default"`, `ariaLabel?: string`) displaying native labels.
- **`yarn check:i18n` (`scripts/check-i18n.mjs`)**: Wired into `scripts/test-harness.ts`; enforces 100% namespace file parity, flattened leaf key parity, non-empty values, and matching `{{placeholder}}` variables across all locales.

## 4. Architecture & Verification

- Follows FSD boundaries (`apps/web/src/shared/i18n`, `apps/web/src/shared/ui/LanguageSwitcher`) and Constitution VI (`--ft-*` tokens, zero hardcoded colors, no Tailwind utilities).
- Verified via `yarn check:i18n`, `biome check --error-on-warnings .`, `yarn check:colors --strict`, `yarn fallow:boundaries`, `yarn typecheck`, Vitest (unit + RTL bilingual suites), and `yarn build` (6 split locale/namespace chunks + PWA precache).
- See [ADR 164](../docs/adr/164-i18n-foundation-auth-shell.md) for trade-offs and architectural rationale.
