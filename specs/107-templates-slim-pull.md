# 107 Templates slim sync pull

Living spec for AI context. ADR: [docs/adr/107-templates-slim-pull.md](../docs/adr/107-templates-slim-pull.md)

## Overview & Requirements

Omit residual **ledgerCategoryTemplates** from personal sync pull after a dedicated templates GET is the read truth. Remap management panel and create-ledger template options off store-as-sole-truth. Push／LWW and categories／funding／shared omits from 100–106 unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | Authenticated `GET /api/ledger-category-templates` returns own rows（incl. tombstones; `names[]` from `names_json`） |
| FR-002 | Personal／combined sync pull omits template rows（always `[]`; no LIMIT dump） |
| FR-003 | Sync push still accepts template writes |
| FR-004 | `queryKeys.personal.catalog.ledgerCategoryTemplates` + `useMergedLedgerCategoryTemplates`（LWW on `id`） |
| FR-005 | Panel＋create-ledger options read via merge facade（session／personal-reads gate） |
| FR-006 | Invalidate `"categories"` refreshes categories **and** templates query keys |
| FR-007 | EXISTS probe on `ledger_category_templates` under `"categories"` |
| FR-008 | Soft-deleted in GET for LWW；UI hides deleted |
| FR-009 | Out of scope: `portfolio_dirty`、watermark、Expo、schema、categories GET shape |

**Success**: Cold empty-cache panel fills in one settled read cycle（SC-001）; sync samples ship empty templates（SC-002）; automated GET／merge／remap／omit tests（SC-003）; writes still push＋refetch（SC-004）; prior omits intact（SC-005）.

## Data Model

No D1 schema change.

| Slice | Behavior |
|-------|----------|
| Sync pull `ledgerCategoryTemplates` | Always `[]` |
| Templates GET | Tombstones＋`names[]`；scoped to signed-in user |
| Store | Write buffer／overlay；not sole remote templates truth |
| `saveLedger` | Optional `categoryTemplateNames` for cold-cache apply |

## API Contracts

`GET /api/ledger-category-templates` — auth required；`{ ledgerCategoryTemplates: [...] }`.

`GET /api/sync?scope=personal|all`: `data.ledgerCategoryTemplates` always `[]`；`invalidate` may include `"categories"`.

Query key: `queryKeys.personal.catalog.ledgerCategoryTemplates`.

Client: `useMergedLedgerCategoryTemplates` → `mergeLwwRows` on `id`.

## Architecture & ADR Link

- Server: `apps/web/functions/api/ledger-category-templates.ts`, `personalCatalog.ts`, `sync.ts`, `syncInvalidateProbes.ts`
- Client: `usePersonalCatalogQuery.ts`, `syncInvalidate.ts`, `LedgerCategoryTemplatesPanel.tsx`, `useLedgerBooksDrawerState.ts`, `financeActions/ledgers.ts`
- Personal sync pull: **no residual entity dump** after 107

Full decision record: [docs/adr/107-templates-slim-pull.md](../docs/adr/107-templates-slim-pull.md).
