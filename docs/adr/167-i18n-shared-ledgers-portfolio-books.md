# ADR 167: Internationalization Phase 4 — Shared Ledgers & Portfolio Books

- **Status**: Accepted (2026-12-30)
- **Living Spec**: [`specs/167-i18n-shared-ledgers-portfolio-books.md`](../../specs/167-i18n-shared-ledgers-portfolio-books.md)
- **Builds On**: [`ADR 164`](./164-i18n-foundation-auth-shell.md), [`ADR 165`](./165-i18n-dashboard-personal-ledger.md), [`ADR 166`](./166-i18n-portfolio-loans-schedules-retirement.md)

## Context

Phases 1–3 (`ADR 164`–`ADR 166`) established two-level lazy-loaded `i18next` catalogs across 12 namespaces covering authentication, shell, dashboard, personal ledger, tanks, reports, personal portfolio, loans, schedules, retirement, command palette, and CSV export. Phase 4 needed to localize the collaborative `/share` workspace—Shared Ledgers (expenses, splits, R2 receipts, categories, templates, stats, members, participants, invites), Shared Portfolio Books (holdings, members/invites, capital entries, event ledger, monthly/yearly party stats), shared `/share` UI shells, and root on-load invite link acceptance (`?invite=` / `?bookInvite=`)—without inflating initial entry bundles, breaking cold-boot invite alerts, or mutating persisted D1/sync state.

## Decisions

### 1. Two Cohesive Lazy Namespaces (`share`, `portfolioBooks`) + Preloaded `common:inviteAccept.*`
- **Decision**: Extend `I18nNamespace` in `apps/web/src/shared/i18n/config.ts` and explicit Vite dynamic `import()` thunks in `i18n.ts` with `"share"` and `"portfolioBooks"` (14 namespaces × 2 locales = 28 catalogs, emitting 4 new hashed JS chunks). Place the 6 on-load invite alert strings (`inviteAccept.*`) in the already-preloaded `common` namespace.
- **Trade-off**: Keeps non-`/share` routes free of collaborative translation bundles and avoids loading portfolio book strings when users only use shared ledgers (and vice versa), while guaranteeing that `useInviteAcceptOnLoad` and cold-load `acceptLedgerInvite` / `acceptPortfolioInvite` error fallbacks resolve cleanly before `/share` ever mounts.

### 2. Localizing Shared `/share` Shells & Receipt Helpers
- **Decision**: Localize `ShareBooksPanelShell`, `ShareDetailHeaderShell`, `ShareMembersInvitesSkeleton`, and `receiptHelpers.ts` (`receiptImageAlt`) directly via `useTranslation` / `i18n.t` rather than leaving hardcoded Traditional Chinese prop defaults or full-width punctuation (`（）`, `～`, `，`) in shared shells.
- **Trade-off**: Eliminates hidden Chinese UI chrome leaks in English mode across both Shared Ledgers and Shared Portfolio Books while keeping prop APIs backward compatible for existing callers and tests.

### 3. Dynamic Getter-Backed API Fallbacks & Live Component Reactivity
- **Decision**: Keep `createSharingContainerApi` fallback messages in `ledgerInviteApi.ts` and `portfolioInviteApi.ts` as live getters calling `i18n.t(...)` (with `get accept()` reading `common:inviteAccept.*` for cold-load safety), and wire `useTranslation` + `t` dependencies in all `/share` components and label helpers.
- **Trade-off**: Guarantees immediate single-render-cycle updates on locale switch with zero D1/API/sync mutations and zero changes to backend API contracts (backend API error-code localization remains scoped to Phase 5).

## Consequences

- `yarn check:i18n` now guards 2 locales × 14 namespaces = 28 catalogs automatically.
- `yarn build` emits 4 new separate hashed chunks (`share-*.js`, `portfolioBooks-*.js` for `en` and `zh-TW`).
- Remaining Phase 5 (AI Chat, OAuth/MCP consent, transactional email templates, and backend API error-code mapping) builds cleanly on the same infrastructure.
