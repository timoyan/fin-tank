# 044 Refactor Cathay Bank Hardcoded Parsing Rules

Living spec for AI context. ADR: [docs/adr/044-refactor-cathay-parsing-rules.md](../docs/adr/044-refactor-cathay-parsing-rules.md)

## Overview & Requirements

Move Cathay-only row dropping out of the parser and onto each Bank’s `statement_hints_json`. The default Taiwan credit-card column layout stays in the parser (shared, not a Cathay switch). Existing Cathay banks keep today’s drop via a **one-shot persist carry-forward** that writes the canonical `dropRules` onto those banks and syncs through the existing personal LWW path. Newly created banks are not special-cased by name. Operators change behavior by editing that bank’s statement hints; no schema table and no new UI editor.

| ID | Requirement |
|----|-------------|
| FR-001 | The product MUST NOT treat the bank **name** (including “國泰” / “Cathay”) as a parse-time switch for column mapping or row dropping. Bank-specific behavior MUST come from that bank’s stored statement hints (and statement-rules text). Older hint keys (`parser: "cathay-united"`, `bank: "cathay"`) are stored hints: they mean “this bank used the former Cathay built-in” until carry-forward (FR-005) writes `dropRules`; they are not a name check. |
| FR-002 | The product MUST apply conditional row-drop rules stored on the Bank. The required first rule type is balance-sum: if every listed label is found next to an amount and those amounts sum to a configured target, omit preview rows whose description matches any configured drop phrase. The canonical Cathay instance is: labels “上期帳單總額” and “本行自動扣繳”, target 0, drop phrases “本行自動扣繳” and “繳款小計”. |
| FR-003 | The product MUST keep a default Taiwan credit-card column layout for banks that do not supply a column-layout override, so statements that parse today without custom hints still parse the same way. |
| FR-004 | A bank’s statement hints MUST be allowed to override that default column layout for that bank only. |
| FR-005 | Banks that already receive today’s built-in Cathay drop (name contains “國泰”, or stored hints use the older Cathay markers) MUST keep that drop after this change without the user re-saving the bank. Newly created banks MUST NOT gain that drop from the name alone. |
| FR-006 | Operators MUST be able to add or change drop rules and the optional column-layout override by editing the Bank’s statement hints. A product release MUST NOT be required for those text/hint changes. |
| FR-007 | A published canonical statement-hints payload MUST describe the former Cathay built-in so operators and test fixtures can reproduce it. Global empty seed data MUST NOT invent a shared Cathay bank row. |
| FR-008 | Malformed statement hints or an unusable column-layout override MUST NOT fail the whole parse. The product falls back to the default layout, skips drop rules from that bad payload, and warns the user. |
| FR-009 | When a balance-sum rule’s labels or amounts cannot be read, the product MUST leave all rows in the preview (that rule does not fire). |

**Success**: SC-001 For a bank that has the canonical Cathay drop rule, 100% of qualifying sample statements omit “本行自動扣繳” and “繳款小計” from the preview and still show the other mapped charges.; SC-002 For a bank with no drop rule and no column override, the preview column mapping and row set match today’s default Taiwan credit-card parse on the same file.; SC-003 100% of existing banks that already receive the built-in Cathay drop still omit those settlement rows on a qualifying statement after the change, with no edit by the user.; SC-004 Changing only that bank’s statement hints is enough for the next parse to use new drop phrases or a new column override; other banks are unchanged.; SC-005 100% of previously accepted Cathay parse examples still pass when the bank is given the published canonical statement-hints payload.; SC-006 A newly created bank named with “國泰” and empty statement hints does not omit the settlement rows (name is not a built-in trigger).

## Data Model

No new D1 tables. Rules are JSON on the existing **Bank**.
## Bank (existing)
| Field | Role in this feature |
|-------|----------------------|
| `id`, `name` | Identity. `name` is **not** a parse switch after carry-forward. |
| `statement_rules_text` | Unchanged LLM prose. |
| `statement_hints_json` | Structured hints (below). Live column; persist + D1 + parse API. |
| `updated_at` | Bumped when carry-forward writes hints so LWW sync pushes the rewrite. |
| `is_deleted` | Skip deleted banks in carry-forward. |
Legacy `bank_statement_profiles.hints_json` is not the parse source. Feature 040 already copies those into Bank; this feature does not write new live data there.
## Statement hints (`statement_hints_json`)
Parsed as JSON object. Formal TS types live in `functions/lib/statementHints.ts`.
```typescript
type ParserType = "regex" | "llm-only";
interface BalanceSumDropRule {
  type: "balanceSum";
  /** Labels to find in extracted text, each followed by an amount */
  fields: string[];
  /** Sum of those printed amounts that activates the drop */
  targetSum: number;
  /** Description substrings of drafts to omit when activated */
  dropDescriptions: string[];
}
type DropRule = BalanceSumDropRule;
interface StatementHints {
  parser?: ParserType | string; // string allowed so legacy "cathay-united" still parses
  bank?: string; // legacy marker only
  regexPattern?: string;
  dropRules?: DropRule[];
}
```
### Canonical Cathay payload (FR-002 / FR-007)

## API Contracts

### Contract: Bank statement hints

**Owner**: `banks.statement_hints_json` (stringified JSON).  
**Consumers**: `structureBankStatementDrafts` / local line parser; persist carry-forward; BanksPanel free-text field.

No new HTTP route. `POST` parse-bank-statement already passes the bank’s hints through.

## Object shape

| Key | Type | Required | Meaning |
|-----|------|----------|---------|
| `parser` | string | no | `"regex"` (try local first) or `"llm-only"`. Legacy: `"cathay-united"` means former Cathay built-in (not a parser mode). |
| `bank` | string | no | Legacy only. `"cathay"` means former Cathay built-in. |
| `regexPattern` | string | no | Replaces the default rest-of-line regex for this bank. Invalid → default + warning. |
| `dropRules` | array | no | Conditional row drops after drafts are produced. |

## `dropRules[]` — `balanceSum`

| Key | Type | Required |
|-----|------|----------|
| `type` | `"balanceSum"` | yes |
| `fields` | string[] (non-empty) | yes |
| `targetSum` | number (finite) | yes |
| `dropDescriptions` | string[] (non-empty) | yes |

Unknown `type`: skip that element.

## Canonical Cathay payload

Use this to reproduce the former built-in drop. Operators paste it into the bank’s hints field. Tests and carry-forward must use the same object exported from `#fn/statementHints`.

```json
{
  "parser": "regex",
  "dropRules": [
    {
      "type": "balanceSum",
      "fields": ["上期帳單總額", "本行自動扣繳"],
      "targetSum": 0,
      "dropDescriptions": ["本行自動扣繳", "繳款小計"]
    }
  ]
}
```

## Parse warnings (normative)

## Architecture & ADR Link

Parser stays in `functions/lib/`. Hint schema and canonical payload are shared via `#fn/statementHints` so persist and parse cannot drift. No new feature slice; BanksPanel already edits `statement_hints_json`.

Key decisions:
- **Config lives on Bank statement hints**: Extend `banks.statement_hints_json` with `dropRules` and optional `regexPattern`. Do not introduce `bank_profiles`. Do not write live rules to `bank_statement_profiles`.
- **Default column layout stays; override is optional**: Keep `parseTaiwanCreditCardLines` + default `REST_FIELDS` for banks without `regexPattern`. If `regexPattern` is present, compile it; on invalid pattern, warn and use the default. Strip Cathay-only comments/strings from the parser. Do **not** require every bank to ship a pattern.
- **One-shot persist carry-forward (not parse-time name checks)**: - Parser applies `dropRules` only (plus Decision 4 marker fallback). **Never** branch on bank name. - On finance persist hydrate / merge, run a **one-shot** pass: for each existing bank that qualifies as “already received the built-in drop” and has no `dropRules`, merge in the canonical Cathay `dropRules`, bump `updated_at`, then set a persist flag (e.g. `cathayDropRulesCarriedForward: true`) so later creates are not name-injected. - Qualifying **before the flag is set**: name contains `國泰`, **or** hints have `parser === "cathay-united"` / `bank === "cathay"`. - After the flag is set: name is ignored. New banks named 國泰 with empty hints stay empty (SC-006). - Sync uses existing `personal` sc…
- **Legacy hint markers at parse time**: If hints JSON has `parser === "cathay-united"` or `bank === "cathay"` and no usable `dropRules`, apply the same canonical balance-sum rule as the published payload. This is hints-driven, not name-driven. After persist rewrite, this is belt-and-suspenders for D1 rows not yet pulled.
- **Canonical payload is published, not seeded globally**: Publish the payload in `contracts/statement-hints.md` and export the same object from `#fn/statementHints` for tests and carry-forward. Do not insert a global Cathay row in `sql/schema.sql` / `sql/seed.sql`. Do not use `mock-data-harness.ts` as the seed path.
- **Fail-soft hints**: Invalid JSON → warn, treat hints as empty, default layout, no drops. Unknown `dropRules[].type` → skip that rule. Invalid `regexPattern` → warn, default layout. Incomplete balance-sum inputs → that rule does not fire. Warnings must not say “國泰世華規則”.
- **No new editor UI**: Keep the existing free-text hints textarea. Optional placeholder / helper text may show the `dropRules` shape. No structured form.

Full decision record: [docs/adr/044-refactor-cathay-parsing-rules.md](../docs/adr/044-refactor-cathay-parsing-rules.md).
