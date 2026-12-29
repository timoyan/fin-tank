# Living Spec 167: Internationalization Phase 4 — Shared Ledgers & Portfolio Books

**Status**: Converged (2026-12-30)  
**ADR**: [`docs/adr/167-i18n-shared-ledgers-portfolio-books.md`](../docs/adr/167-i18n-shared-ledgers-portfolio-books.md)

## 1. Overview & Requirements

Extends Fin Tank's bilingual (`en` + `zh-TW`) coverage to the entire `/share` collaborative workspace and on-load invite acceptance flows while preserving on-demand lazy chunk loading, verbatim user-authored names, zero D1/sync mutations on locale switch, and 100% automated translation parity.

- **New Feature Namespaces (`en` + `zh-TW`)**:
  - `share`: `/share` mobile sub-navigation (`ShareLayout`), shared `/share` UI shells (`ShareBooksPanelShell`, `ShareDetailHeaderShell`, `ShareMembersInvitesSkeleton`), receipt alt helper (`receiptHelpers`), and all `manage-ledgers` surfaces (ledger list, create form, drawer/header/tabs/status banners/mobile dialogs, categories, category templates, expense list/form/basics/currency/splits/read-only view, receipt upload/compression/preview/delete & fallbacks, statistics report, members, participants, invites, MCP access, and sync/API fallbacks).
  - `portfolioBooks`: All `manage-portfolio-books` surfaces (portfolio book list, create form, manage dialog, drawer, selected header, detail tabs, members/participants/invites/MCP access, capital section/panel/entry dialog & form, capital event ledger, monthly/yearly party statistics tables, and sync/API fallbacks).
- **Preloaded `common` Extension (`inviteAccept.*`)**:
  - Localizes `useInviteAcceptOnLoad` (`?invite=` and `?bookInvite=`) join/already-member/error alerts and cold-load `acceptLedgerInvite` / `acceptPortfolioInvite` error fallbacks so direct invite URLs work before `/share` mounts.
- **Live Reactivity & Data Integrity**: Switching locales updates all `/share` labels, tabs, shells, date-range separators (`–` in `en`, `～` in `zh-TW`), and statistics immediately without page reload or manual rerender, and never mutates persisted entities or triggers cloud sync writes. User-authored names (ledger names, category names, expense titles/memos, participant names, book names, party names, capital notes) render verbatim.
- **Out of Scope (Deferred to Phase 5)**: AI Chat UI & System Prompt `Accept-Language`, OAuth consent page, transactional email templates, and backend API error-code mapping.

## 2. Data Model

Client-only localization state (zero D1 schema or backend API changes):

- `I18nNamespace = "common" | "auth" | "shell" | "dashboard" | "ledger" | "tanks" | "report" | "portfolio" | "loans" | "schedules" | "retirement" | "tools" | "share" | "portfolioBooks"`.

## 3. Module & CLI Contracts

- **`@/shared/i18n`**: `I18N_NAMESPACES` and `CATALOG_LOADERS` cover all 14 namespaces × 2 locales (`en`, `zh-TW`) = 28 catalogs with explicit Vite dynamic `import()` thunks.
- **`apps/web/src/test/{setup,setup-node}.ts`**: Synchronously preload all 14 namespaces for both locales (defaulting to `zh-TW` in `beforeEach` for backward compatibility with existing tests).
- **`yarn check:i18n`**: Enforces 100% file, flattened leaf-key, non-empty value, and `{{placeholder}}` parity across all 2 locales × 14 namespaces.

## 4. Architecture & Verification

- Follows FSD boundaries (`yarn fallow:boundaries` PASS) and Constitution VI (`yarn check:colors --strict` PASS, zero Tailwind utilities).
- Verified via `yarn check:i18n`, `biome check --error-on-warnings .` (1,157 files, 0 errors/warnings), `yarn typecheck`, Vitest (28/28 Phase 4 + shared + i18n test files, 141/141 tests including bilingual & live-switch RTL suites), `yarn build` (4 new separate hashed locale chunks: `share-*.js`, `portfolioBooks-*.js`), and `project-reviewer` sign-off (0 Blocking / 0 Suggestion / 0 Nit).
- See [ADR 167](../docs/adr/167-i18n-shared-ledgers-portfolio-books.md) for architectural decisions and trade-offs.
