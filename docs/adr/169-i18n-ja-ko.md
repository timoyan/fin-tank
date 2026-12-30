# ADR 169: Multi-Language Expansion — Japanese (`ja`) & Korean (`ko`)

**Date**: 2026-12-30
**Status**: Accepted
**Living Spec**: [`specs/169-i18n-ja-ko.md`](../../specs/169-i18n-ja-ko.md)

## Context

Specs 164–168 established Fin Tank's 16-namespace lazy-loaded i18n architecture for `en` and `zh-TW`. Expanding to Japanese (`ja`) and Korean (`ko`) exercises the multi-locale extensibility of the system across frontend catalogs, CJK number/date formatting, backend `Accept-Language` resolution, transactional emails, and AI chat system prompts.

## Decisions

1. **Two-Letter Canonical Tags (`"ja"`, `"ko"`)**:
   - Chosen over region-qualified tags (`"ja-JP"`, `"ko-KR"`) because Japanese and Korean each have a single primary written standard in Fin Tank, keeping catalog paths and `document.documentElement.lang` concise while still normalizing any `ja-*` / `ko-*` (hyphen or underscore) BCP-47 input tags.
2. **East Asian Myriad (`10^4` / `10^8`) Grouping for CJK Charts**:
   - `NetWorthTimelineChart.tsx` and `RetirementTrajectoryChart.tsx` group `"zh-TW"`, `"ja"`, and `"ko"` under myriad (`10^4`) and hundred-million (`10^8`) compact tick thresholds (`萬`/`億`, `万`/`億`, `만`/`억`), while `"en"` retains `k`/`M`/`B` (`10^3`/`10^6`/`10^9`).
   - Replaced remaining binary `locale === "zh-TW"` checks in month labels (`ja: 1月`, `ko: 1월`), collation sorting (`zh-Hant`, `ja`, `ko`, `en`), and Passkey / Session / Invite timestamps (`getActiveLocale()`).
3. **Module-Level Localized AI Chat Notes & Full Prompt Parity**:
   - Hoisted backend `api/chat.ts` inline tool/system notes into a module-level `LOCALIZED_NOTES` table keyed by `LocalizedNoteKey` × `SupportedLocale`, avoiding per-call object allocation.
   - Aligned `ja` and `ko` `chatSystemPrompt()` rules with `en` and `zh-TW` (including multi-turn shared-ledger disambiguation and mixed query + write draft handling).
4. **Canonical Glossary Enforcement & Test Default Preservation**:
   - Enforced consistent Japanese and Korean financial domain terms (explicitly avoiding any "investment tank" phrasing per Constitution III) and kept `apps/web/src/test/{setup,setup-node}.ts` defaulting to `"zh-TW"` so existing tests remain regression-free while new `ja`/`ko` unit tests verify all 4-locale paths directly.

## Consequences

- **Positive**: Adding future locales continues to scale linearly via `config.ts`, `i18n.ts`, `locales/<lang>/*.json`, `#fn/locale`, `#fn/emailTemplates`, and AI chat prompt/note maps, guarded automatically by `yarn check:i18n` (64 catalogs).
- **Trade-offs**: Maintaining 64 JSON catalogs requires keeping all 4 locales synchronized on future feature additions (`yarn check:i18n` enforces this at commit and CI time).
