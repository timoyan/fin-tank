# Living Spec 169: Multi-Language Expansion — Japanese (`ja`) & Korean (`ko`)

**Status**: Converged (2026-12-30)
**ADR**: [`docs/adr/169-i18n-ja-ko.md`](../docs/adr/169-i18n-ja-ko.md)

## 1. Overview & Requirements

Expands Fin Tank's two-tier lazy-loaded internationalization architecture (Specs 164–168) from 2 locales (`en`, `zh-TW`) to **4 locales** (`en`, `zh-TW`, `ja`, `ko`) across the full SPA and Cloudflare Pages Functions backend, keeping `en` as the default fallback locale and zero D1 schema or API contract changes.

- **Locale Detection & Switching (`FR-001`–`FR-004`)**:
  - Frontend `config.ts` and backend `#fn/locale` normalize `ja` / `ja-*` (case-insensitive, `-` or `_`) → `"ja"` and `ko` / `ko-*` → `"ko"`, honoring `localStorage["ft-locale"]` → `navigator.languages` → `"en"` on the client and quality-weighted `Accept-Language` on the server.
  - `LanguageSwitcher` renders all four native labels (`English`, `繁體中文`, `日本語`, `한국어`), preloads active namespaces before switching, and preserves the active locale on chunk-load failure.
- **Full 16-Namespace Coverage (`FR-005`, `FR-006`, `FR-010`)**:
  - Added 32 lazy-loaded JSON catalogs (`apps/web/src/shared/i18n/locales/ja/*.json` and `ko/*.json`, 2,089 keys per locale, 4,178 translated entries) covering all 16 namespaces (`common`, `auth`, `shell`, `dashboard`, `ledger`, `tanks`, `report`, `portfolio`, `loans`, `schedules`, `retirement`, `tools`, `share`, `portfolioBooks`, `chat`, `oauth`).
  - `yarn check:i18n` validates all **4 locales × 16 namespaces = 64 catalogs** for 100% file, flattened leaf-key, non-empty value, and `{{placeholder}}` parity.
  - Vite emits separate hashed lazy chunks for each `(locale, namespace)` catalog so `en`/`zh-TW` initial bundle size does not regress.
- **4-Locale Formatters & Charts (`FR-007`)**:
  - Eliminated binary `zh-TW`-only conditionals across `cashflowChartData.ts` (`ja: ${m}月`, `ko: ${m}월`), `personalInvestMonthStats.ts` (4-locale collation), `NetWorthTimelineChart.tsx` & `RetirementTrajectoryChart.tsx` (East Asian myriad `10^4`/`10^8` compact ticks: `萬`/`億`, `万`/`億`, `만`/`억`; `en`: `k`/`M`/`B`), and date displays in `PasskeyManager.tsx`, `RegistrationInvitesPanel.tsx`, and `manage-sessions/lib/formatDateTime.ts`.
- **Backend Localization (`FR-008`, `FR-009`)**:
  - `#fn/emailTemplates` supports all 4 locales for `verification`, `account_exists`, `password_reset`, and `email_change` emails with `escapeHtml(link)` protection.
  - `chatSystemPrompt()` (`#fn/chatReads/tools`) and module-level `LOCALIZED_NOTES` (`functions/api/chat.ts`) localize AI assistant instructions (including multi-turn shared-ledger disambiguation and mixed query/write turns) and inline tool/system notes across all 4 locales.

## 2. Data Model

- `SupportedLocale = "en" | "zh-TW" | "ja" | "ko"` (mirrored in `apps/web/src/shared/i18n/config.ts` and `apps/web/functions/lib/locale.ts`; `DEFAULT_LOCALE = "en"`).
- `LOCALE_LABELS`: `{ en: "English", "zh-TW": "繁體中文", ja: "日本語", ko: "한국어" }`.
- 64 static JSON catalog files under `apps/web/src/shared/i18n/locales/<locale>/<namespace>.json`.
- Zero D1 table, column, or sync watermark changes.

## 3. Contracts

- **Frontend Normalization**: `normalizeLocale("ja-JP" | "ja_JP" | "ja")` → `"ja"`; `normalizeLocale("ko-KR" | "ko_KR" | "ko-Hang-KR" | "ko")` → `"ko"`; unsupported → `null` (falls back to `"en"`).
- **Backend `Accept-Language`**: `parseAcceptLanguage()` mirrors frontend normalization, honors `q` weights `(0, 1]`, preserves header order on ties, ignores `q <= 0` or invalid `q`, defaults to `"en"`.
- **Lazy Loading**: `CATALOG_LOADERS` declares explicit static dynamic `import()` thunks for all 64 `(locale, namespace)` pairs.
- **Canonical Financial Glossary**: Consistent Japanese (`口座`, `カテゴリ`, `共有帳簿`, `共有投資ブック`, `ローン`, `定期予定`, `退職シミュレーション`, `純資産`, `チャット`) and Korean (`계좌`, `카테고리`, `공유 장부`, `공유 투자장`, `대출`, `정기 일정`, `은퇴 시뮬레이션`, `순자산`, `채팅`) terminology preserving Constitution III domain invariants (no "investment tank" term).

## 4. Architecture & Verification

- Verified via `yarn check:i18n` (4 locales, 16 namespaces), `biome check --error-on-warnings .` (1,200 files, 0 errors/warnings), `yarn check:colors --strict`, `yarn fallow:boundaries`, `yarn typecheck`, Vitest (Round 1: 45 files / 212 tests; Round 2: 15 files / 76 tests including `ja`/`ko` end-to-end `chat.test.ts` `localizedNote()` assertions), `yarn build` (separate hashed lazy chunks), and `project-reviewer` Round 2 sign-off (**0 Blocking / 0 Suggestion / 0 Nit**).
- See [ADR 169](../docs/adr/169-i18n-ja-ko.md) for architectural decisions and trade-offs.
