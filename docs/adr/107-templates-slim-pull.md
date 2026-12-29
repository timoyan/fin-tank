# ADR 107: Templates slim sync pull

**Date**: 2026-09-26  
**Status**: Accepted  

## Context

After 100–106, the last residual personal sync pull entity was `ledgerCategoryTemplates`. Management panel and create-ledger template options still treated the Zustand store as sole remote truth, so cold cache after an empty pull showed no templates.

## Decision

1. **Dedicated GET** — `GET /api/ledger-category-templates` via `listLedgerCategoryTemplates` in `#fn/personalCatalog` (same `names_json` parse as the former sync mapper; includes soft-delete tombstones).
2. **Omit from sync pull** — `data.ledgerCategoryTemplates` always `[]`; remove the residual personal LIMIT query. Push upsert unchanged.
3. **Client merge** — `queryKeys.personal.catalog.ledgerCategoryTemplates` + `useMergedLedgerCategoryTemplates` (`mergeLwwRows` on `id`); panel and drawer options use the merge facade behind `useCatalogSessionEnabled`.
4. **Invalidate reuse** — Domain `"categories"` invalidates both category catalog and templates keys; EXISTS probe adds `ledger_category_templates`.
5. **Cold-cache create** — `saveLedger` accepts optional `categoryTemplateNames` so create-ledger can seed from merged rows when the store has no template yet.
6. **Out of scope** — `portfolio_dirty`, watermark redesign, Expo／native remap, D1 schema changes.

## Consequences

- **Positive**: Personal sync pull has no residual entity dump; templates cold-cache works via dedicated GET; invalidate vocabulary unchanged.
- **Negative**: Call sites that apply a template by id alone still need store or `categoryTemplateNames`; LocalStorage may keep stale template rows until overlay／writes win.
- **Follow-ups**: Optional `portfolio_dirty`／watermark（see [docs/react-query-read-model.md](../react-query-read-model.md)）.
