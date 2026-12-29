# ADR 042: Optimize Category Matching

**Date**: 2026-09-27
**Status**: Accepted

## Context

Speed up and improve bank-statement category suggestions by combining an exact-match fast path for recurring descriptions with LLM few-shot prompting for fuzzy / mutated strings, without shipping a full rules UI.

## Decision

1. **LLM few-shot + exact-match fast path** — Use historical description→category mappings as few-shot examples for fuzzy matches; short-circuit identical recurring strings with a client-side exact match (zero LLM latency).
2. **Top-100 historical mappings** — Bound the `historicalMappings` payload to the 100 most frequent expense descriptions to stay within Workers FormData and LLM context limits.
3. **Structure** — Keep matching helpers inside `import-bank-statement`; no new sync schema.

## Consequences

- **Positive**: Recurring merchants stay instant; mutated descriptions still get AI suggestions without a manual rules UI.
- **Negative**: Rare descriptions outside the top-100 window may get weaker few-shot context; configurable rules UI stays deferred.
