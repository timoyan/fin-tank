# ADR 168: Internationalization Phase 5 — AI Chat, OAuth/MCP & Backend

- **Status**: Accepted (2026-12-30)
- **Living Spec**: [`specs/168-i18n-ai-oauth-backend.md`](../../specs/168-i18n-ai-oauth-backend.md)
- **Builds On**: [`ADR 164`](./164-i18n-foundation-auth-shell.md), [`ADR 165`](./165-i18n-dashboard-personal-ledger.md), [`ADR 166`](./166-i18n-portfolio-loans-schedules-retirement.md), [`ADR 167`](./167-i18n-shared-ledgers-portfolio-books.md)

## Context

Phases 1–4 (`ADR 164`–`ADR 167`) localized all core SPA workspaces across 14 namespaces. Phase 5 closes the remaining user-facing and backend-driven surfaces: the AI Chat widget and Workers AI system prompt, the OAuth authorization consent page and Settings Agents / Audit Log panel, all four account-lifecycle transactional emails, and server-originated API error translation—without breaking existing API consumers, `apps/mail`, MCP tool contracts, or initial bundle budgets.

## Decisions

### 1. Lazy `chat` & `oauth` Namespaces + Preloaded `common:chatDock.*` & `common:apiErrors.*`
- **Decision**: Add `"chat"` and `"oauth"` as explicit Vite dynamic `import()` namespaces (bringing the total to 16 namespaces × 2 locales = 32 catalogs), while placing the 3 always-mounted `AiChatDock` strings (`chatDock.*`) and the centralized `apiErrors.*` map in preloaded `common.json`.
- **Trade-off**: Keeps initial login/dashboard bundles free of AI Chat and OAuth strings while guaranteeing zero raw-key flashes for cold-load errors and the persistent chat dock button.

### 2. Decoupled Backend `Accept-Language` Resolver (`#fn/locale`)
- **Decision**: Implement a pure, zero-dependency quality-weighted `parseAcceptLanguage` / `resolveRequestLocale` module in `apps/web/functions/lib/locale.ts` mirroring frontend `normalizeLocale()` rules (defaulting to `"en"`, skipping invalid/empty `q=` or `q<=0`).
- **Trade-off**: Keeps Workers (`apps/web/functions`) and SPA (`apps/web/src`) TypeScript projects strictly decoupled (Constitution II) while guaranteeing identical tag normalization across frontend and backend.

### 3. Full Guardrail-Equivalent Bilingual AI System Prompt
- **Decision**: Provide a dedicated English system prompt alongside Traditional Chinese in `chatSystemPrompt(nowMs, locale)` (`apps/web/functions/lib/chatReads/tools.ts`) and localize inline system/tool notes in `apps/web/functions/api/chat.ts`, while keeping all tool names and JSON schemas invariant.
- **Trade-off**: Avoids model language drift back into Chinese on Gemma 4 26B (which occurs when only appending a one-line language instruction to a Chinese prompt), at the cost of maintaining parallel guardrail copy. Future locales (`ja`, `ko`, etc.) can reuse the English guardrail prompt with a target reply-language directive.

### 4. Bilingual Transactional Email Templates in Pages Functions (`#fn/emailTemplates`)
- **Decision**: Centralize all 4 bilingual email templates (`verification`, `account_exists`, `password_reset`, `email_change`) in `apps/web/functions/lib/emailTemplates.ts` with HTML-escaped links in HTML bodies and raw links in plain-text bodies, keeping `apps/mail` an unchanged transport relay.
- **Trade-off**: Zero coordinated multi-worker deployment changes or secret rotations required, and easy horizontal extension to new locales.

### 5. Additive Machine-Readable API Error Codes (`{ error, code? }`)
- **Decision**: Extend `jsonError(message, status, code?)` to emit an optional `code` alongside the unchanged `error` string, and map recognized codes on the client via `resolveApiErrorMessage()` (`common:apiErrors.*`) with graceful fallback to `body.error` then caller fallback.
- **Trade-off**: 100% backward-compatible with existing API clients, MCP/OAuth callers, and tests asserting `body.error` / HTTP status codes; future frontend locales automatically localize all mapped API errors with zero backend edits.

## Consequences

- All 5 planned i18n phases (`Spec 164`–`Spec 168`) are complete, covering 100% of user-facing SPA views, AI Chat, OAuth/MCP consent & audit UI, transactional emails, and standardized API errors across `en` and `zh-TW`.
- `yarn check:i18n` now guards 2 locales × 16 namespaces = 32 catalogs automatically.
- Adding future locales (e.g. `ja`, `ko`) requires only adding `locales/<lang>/*.json`, registering the tag in frontend `config.ts`/`i18n.ts` and backend `locale.ts`/`emailTemplates.ts`, with zero D1 migrations and zero bundle impact on existing locales.
