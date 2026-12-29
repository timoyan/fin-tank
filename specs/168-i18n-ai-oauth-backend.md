# Living Spec 168: Internationalization Phase 5 — AI Chat, OAuth/MCP & Backend

**Status**: Converged (2026-12-30)  
**ADR**: [`docs/adr/168-i18n-ai-oauth-backend.md`](../docs/adr/168-i18n-ai-oauth-backend.md)

## 1. Overview & Requirements

Completes Fin Tank's 5-phase bilingual (`en` + `zh-TW`) rollout by localizing the in-app AI Chat experience (UI + language-aware system prompt), OAuth consent & agent management/audit log UI, all four transactional emails, and backward-compatible API error-code mapping with automatic `Accept-Language` propagation.

- **New Lazy Feature Namespaces (`en` + `zh-TW`)**:
  - `chat`: `AiStreamPractice`, `ChatComposer` (with live-translatable attachment notices/errors), `ChatQuickPrompts`, `ChatMessageItem`, `ChatDraftCard` (kind/field/missing/option labels, warnings, settled link), `useFinanceChat` status notices, and `compressChatImage` client errors.
  - `oauth`: `AuthorizeConsentPage`, `ConsentResourceSelector`, `OAuthGrantsPanel`, `AgentAuditLog` (including locale-aware resource label separators and `Intl` timestamps), and `auditLabels`.
- **Preloaded `common` Extensions**:
  - `common:chatDock.*`: `open`, `loading`, `retry` for the always-mounted `AiChatDock` trigger before the lazy `chat` chunk loads.
  - `common:apiErrors.*`: Centralized client-side error-code catalog covering auth, passkeys, authz, and AI chat/draft error codes for cold-load safety on any route.
- **Locale Propagation & Backend Resolution**:
  - `apiClient.ts` attaches `Accept-Language: getActiveLocale()` via `beforeRequest` hook; raw `fetch` calls in `useFinanceChat.ts` and `ChatDraftCard.tsx` also send `Accept-Language`.
  - Backend `apps/web/functions/lib/locale.ts` parses quality-weighted BCP-47 `Accept-Language` headers deterministically (`en`/`en-*` → `"en"`; `zh-tw`/`zh-hant`/`zh-hant-*`/`zh-hk`/`zh-mo` → `"zh-TW"`; invalid/empty `q=` or `q<=0` skipped; default `"en"`).
- **AI Chat System Prompt (`POST /api/chat`)**:
  - `chatSystemPrompt(nowMs, locale)` and inline system/tool notes in `apps/web/functions/api/chat.ts` adapt to `resolveRequestLocale(request)` while preserving all tool names, schemas, read-only vs. draft-card confirmation guardrails, verified `/personal?tx=<id>` allowlisting, and image-analysis rules.
- **Bilingual Transactional Emails**:
  - `apps/web/functions/lib/emailTemplates.ts` renders HTML-escaped `{ subject, text, html }` in `en` and `zh-TW` for all 4 transactional emails (`verification`, `account_exists`, `password_reset`, `email_change`), invoked with `resolveRequestLocale(request)` from `register`, `resend-verification`, `forgot-password`, and `email-change/request`. `apps/mail` remains an unchanged transport relay.
- **Backward-Compatible API Error Codes**:
  - `jsonError(message, status, code?)` emits additive `{ error, code }` when `code` is provided (omitting `code` when undefined) across auth, authz, `authenticate`, chat, and chat-draft endpoints without breaking HTTP status codes or existing `error` text.
  - `resolveApiErrorMessage(body, fallback)` in `apps/web/src/shared/api/apiErrorCode.ts` (wired into `apiErr.ts`, `useFinanceChat.ts`, and `ChatDraftCard.tsx`) resolves recognized `code` keys from `common:apiErrors.*`, falling back to `body.error` then `fallback`.

## 2. Data Model

Zero D1 database schema changes or migrations. Runtime contracts:

- `I18nNamespace` expanded to **16 namespaces** (`common`, `auth`, `shell`, `dashboard`, `ledger`, `tanks`, `report`, `portfolio`, `loans`, `schedules`, `retirement`, `tools`, `share`, `portfolioBooks`, `chat`, `oauth`) × 2 locales = **32 catalogs**.
- Backend `SupportedLocale = "en" | "zh-TW"` (`apps/web/functions/lib/locale.ts`).
- Wire error payload: `{ error: string; code?: string }`.

## 3. Module & CLI Contracts

- **`@/shared/i18n`**: `I18N_NAMESPACES` and `CATALOG_LOADERS` cover all 16 namespaces × 2 locales (`en`, `zh-TW`) with explicit Vite dynamic `import()` thunks.
- **`apps/web/src/test/{setup,setup-node}.ts`**: Synchronously preload all 16 namespaces for both locales (defaulting to `zh-TW` in `beforeEach`).
- **`yarn check:i18n`**: Enforces 100% file, leaf-key, non-empty value, and `{{placeholder}}` parity across all 2 locales × 16 namespaces.

## 4. Architecture & Verification

- Follows FSD boundaries (`yarn fallow:boundaries` PASS) and Constitution VI (`yarn check:colors --strict` PASS, zero Tailwind utilities).
- Verified via `yarn check:i18n` (2 locales, 16 namespaces), `biome check --error-on-warnings .` (1,168 files, 0 errors/warnings), `yarn typecheck`, Vitest (25/25 files, 213/213 tests including bilingual & live-switch component tests and backend `locale` / `emailTemplates` / `chatReads` / `chatWrites` tests), `yarn build` (separate `chat-*.js` and `oauth-*.js` lazy chunks), and `project-reviewer` Round 2 sign-off (0 Blocking / 0 Suggestion / 0 Nit).
- See [ADR 168](../docs/adr/168-i18n-ai-oauth-backend.md) for architectural decisions and trade-offs.
