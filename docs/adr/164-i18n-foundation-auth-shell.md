# ADR 164: Internationalization Phase 1 — Two-Level Lazy Catalogs, Auth & Shell

- **Status**: Accepted
- **Date**: 2026-12-29
- **Living Spec**: [`specs/164-i18n-foundation-auth-shell.md`](../../specs/164-i18n-foundation-auth-shell.md)

## Context

Fin Tank is now an open-source self-hosted project with English (`README.md`) as its primary public documentation language, while ~312 frontend files and ~59 backend files still contained hardcoded Traditional Chinese strings. Rolling out full i18n in a single PR would be high-risk and unreviewable, and statically bundling all translation JSON files into the main entry chunk would bloat initial load as more phases and locales are added.

## Decisions

1. **Runtime & FSD Placement (`i18next` + `react-i18next` in `@/shared/i18n`)**:
   - Place all i18n runtime, config, formatting helpers, and locale JSON catalogs under `apps/web/src/shared/i18n/` (FSD `shared` layer) so `app`, `pages`, `widgets`, `features`, and `entities` can consume `@/shared/i18n` without boundary violations.
   - Avoid `i18next-http-backend` against unhashed `public/locales/`; instead use a custom `i18next` `BackendModule` backed by explicit Vite dynamic `import()` map entries per `(locale, namespace)` pair so Vite emits content-hashed chunks automatically precached by `vite-plugin-pwa`.

2. **Two-Level On-Demand Code-Splitting (`locales/<locale>/<namespace>.json`)**:
   - Organize catalogs by locale (`en`, `zh-TW`) and functional namespace (`common`, `auth`, `shell` in Phase 1; extensible for Phases 2–5).
   - `initI18n()` preloads only `common` for the detected locale before `root.render` (chaining `.catch(() => undefined).finally(...)` so offline boot never rejects unhandled), with `fallbackLng: "en"` and `react: { useSuspense: false }` so switching languages or loading secondary namespaces never flashes a blank Suspense screen.
   - `AppErrorBoundary` and root session/email-change banners read from `common` so localized strings are always available even on unauthenticated routes.

3. **Client-Side Detection, Persistence & Resilience**:
   - Priority: `localStorage["ft-locale"]` → `navigator.languages`/`navigator.language` → `"en"`.
   - `normalizeLocale()` maps `zh-TW`, `zh-Hant*`, `zh-HK`, `zh-MO` → `"zh-TW"`, `en*` → `"en"`, and all unsupported/corrupted values → `null` (falling through to `"en"`).
   - `setLocale(next)` preloads currently loaded namespaces for `next` before calling `i18n.changeLanguage(next)`, persists to `localStorage["ft-locale"]` inside `try/catch`, syncs `document.documentElement.lang`, and preserves the previous locale if a chunk load fails.
   - Zero D1 schema or API changes; preference stays client-side so it works identically before and after login.

4. **Language Switcher Surfaces & Design System Reuse**:
   - Built reusable `LanguageSwitcher` (`@/shared/ui/LanguageSwitcher`) wrapping `AppSelect` with native labels (`English`, `繁體中文`) and `--ft-*` tokens.
   - Mounted on LoginPage (`compact`), Settings `general` tab (`GeneralSettingsTab`, keeping `tanks` as the default landing tab), and Mobile `MoreAccountPanel`, plus a one-click desktop rail toggle (`rail-language-toggle`) in `AppHeader` footer matching `.ft-rail` styling in both expanded and collapsed modes.

5. **Automated CI Parity Guard (`scripts/check-i18n.mjs`)**:
   - Zero-dependency Node ESM script wired to `yarn check:i18n` and `scripts/test-harness.ts` enforcing 100% namespace file parity, flattened leaf key parity, non-empty values, and identical `{{placeholder}}` sets across all locales.

6. **Vitest Backward Compatibility**:
   - `apps/web/src/test/setup.ts` and `setup-node.ts` synchronously preload Phase 1 catalogs and reset active locale to `"zh-TW"` in `beforeEach` so all pre-existing Traditional Chinese assertions remain green while new i18n tests explicitly verify both `"en"` and `"zh-TW"`.

## Consequences

- Production build emits 6 separate hashed chunks (`en`/`zh-TW` × `common`/`auth`/`shell`) without bloating the main entry bundle.
- Phases 2–5 can incrementally add domain namespaces (`dashboard`, `personal`, `portfolio`, `share`, `chat`, etc.) using the exact same dynamic loader and CI parity guard.
- Adding a third language requires only adding `locales/<lang>/*.json`, registering it in `config.ts` / `i18n.ts`, and passing `yarn check:i18n`.
