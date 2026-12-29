# ADR 044: Refactor Cathay Bank Hardcoded Parsing Rules

**Date**: 2026-09-27
**Status**: Accepted

## Context

Move Cathay-only row dropping out of the parser and onto each Bank’s `statement_hints_json`. The default Taiwan credit-card column layout stays in the parser (shared, not a Cathay switch). Existing Cathay banks keep today’s drop via a **one-shot persist carry-forward** that writes the canonical `dropRules` onto those banks and syncs through the existing personal LWW path. Newly created banks are not special-cased by name. Operators change behavior by editing that bank’s statement hints; no schema table and no new UI editor.

## Decision

1. **Config lives on Bank statement hints** — Extend `banks.statement_hints_json` with `dropRules` and optional `regexPattern`. Do not introduce `bank_profiles`. Do not write live rules to `bank_statement_profiles`.

2. **Default column layout stays; override is optional** — Keep `parseTaiwanCreditCardLines` + default `REST_FIELDS` for banks without `regexPattern`. If `regexPattern` is present, compile it; on invalid pattern, warn and use the default. Strip Cathay-only comments/strings from the parser. Do **not** require every bank to ship a pattern.

3. **One-shot persist carry-forward (not parse-time name checks)** — - Parser applies `dropRules` only (plus Decision 4 marker fallback). **Never** branch on bank name. - On finance persist hydrate / merge, run a **one-shot** pass: for each existing bank that qualifies as “already received the built-in drop” and has no `dropRules`, merge in the canonical Cathay `dropRules`, bump `updated_at`, then set a persist flag (e.g. `cathayDropRulesCarriedForward: true`) so later creates are not name-injected. - Qualifying **before the flag is set**: name contains `國泰`, **or** hints have `parser === "cathay-united"` / `bank === "cathay"`. - After the flag is set: name is ignored. New banks named 國泰 with empty hints stay empty (SC-006). - Sync uses existing `personal` sc…

4. **Legacy hint markers at parse time** — If hints JSON has `parser === "cathay-united"` or `bank === "cathay"` and no usable `dropRules`, apply the same canonical balance-sum rule as the published payload. This is hints-driven, not name-driven. After persist rewrite, this is belt-and-suspenders for D1 rows not yet pulled.

5. **Canonical payload is published, not seeded globally** — Publish the payload in `contracts/statement-hints.md` and export the same object from `#fn/statementHints` for tests and carry-forward. Do not insert a global Cathay row in `sql/schema.sql` / `sql/seed.sql`. Do not use `mock-data-harness.ts` as the seed path.

6. **Fail-soft hints** — Invalid JSON → warn, treat hints as empty, default layout, no drops. Unknown `dropRules[].type` → skip that rule. Invalid `regexPattern` → warn, default layout. Incomplete balance-sum inputs → that rule does not fire. Warnings must not say “國泰世華規則”.

7. **No new editor UI** — Keep the existing free-text hints textarea. Optional placeholder / helper text may show the `dropRules` shape. No structured form.

8. **Structure** — Parser stays in `functions/lib/`. Hint schema and canonical payload are shared via `#fn/statementHints` so persist and parse cannot drift. No new feature slice; BanksPanel already edits `statement_hints_json`.

## Consequences

- **Positive**: Extend `banks.statement_hints_json` with `dropRules` and optional `regexPattern`. Do not introduce `bank_profiles`. Do not write live rules to `bank_statement_profiles`.
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
