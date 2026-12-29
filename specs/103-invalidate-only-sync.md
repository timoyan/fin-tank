# 103 Invalidate-only sync (P4)

Living spec for AI context. ADR: [docs/adr/103-invalidate-only-sync.md](../docs/adr/103-invalidate-only-sync.md)

## Overview & Requirements

Sync pull stops shipping P0–P3 API-covered entity arrays and instead returns `invalidate: SyncInvalidateDomain[]`. Client maps domains onto existing `queryKeys.personal`／`queryKeys.shared`／stats／transactions prefixes. Residual merge remains for members／participants, ledger category templates, and invest-kind transactions. The `transactions` invalidate probe covers **all** personal transaction kinds (so cash／transfer list GETs refresh); invest residual pull is unchanged. Writes／push／LWW unchanged. First session settle opens the reads gate without invalidate.

| ID | Requirement |
|----|-------------|
| FR-001／010 | Pull expresses staleness as invalidate domains (+ optional watermark deferred) |
| FR-002／007 | Map domains → query keys; absent field → scope-root fallback; present `[]` → quiet |
| FR-003 | Covered domains must not depend on pull entity merge |
| FR-004 | Sync push／LWW／scopes／dirty path remain |
| FR-005 | Cold start via reads gate＋dedicated GETs |
| FR-006 | Shared dirty／ledgers settle use same invalidate vocabulary |
| FR-008 | Last-good on refetch／error |
| FR-009 | Residual merge: members／participants／templates／invest txs |
| FR-011 | Tolerate omitted entities＋unknown domain tokens |
| FR-012 | No new member GETs／invest slim／GET contract changes |

**Out of scope**: members／invites／receipts dedicated list APIs; invest slim; `portfolio_dirty`; watermark／version map; native／Expo.

## Data Model

No D1 schema change.

### SyncInvalidateDomain

`funding`｜`categories`｜`transactions`｜`stats`｜`instruments`｜`schedules`｜`loans`｜`billPayments`｜`ledgers`｜`portfolio`

### Covered keys (always `[]` on pull)

`banks`, `fundingLocations`, `groups`, `categories`, `tankTypes`, `schedules`, `loans`, `loanRatePeriods`, `instruments`, `positions`, `bankBillPayments`, `ledgers`, `ledgerExpenses`, `ledgerCategories`, `portfolioBooks`, `portfolioCapitalEvents`

### Residual keys (still merged)

`ledgerCategoryTemplates`, `transactions` (invest kinds), `ledgerMembers`, `ledgerParticipants`, `portfolioMembers`, `portfolioParticipants`

## API Contracts

`GET /api/sync` — additive `invalidate: SyncInvalidateDomain[]` (may be `[]`). Emission: full scope set when `since === 0`; else EXISTS probes on covered tables filtered by scope. Unknown client tokens ignored.

`POST /api/sync` — unchanged.

Client settle:

| Pull `invalidate` | Non-first settle |
|-------------------|------------------|
| non-empty array | `applySyncInvalidate` → mapped query keys |
| `[]` (present) | no-op (quiet) |
| absent／`undefined` | scope roots `["personal"]`／`["shared"]` |
| first settle of session | gate only (ignore list) |

## Architecture & ADR Link

- **Server**: `functions/api/sync.ts`＋`#fn/syncInvalidate`＋`#fn/syncInvalidateProbes`
- **Client**: `runClientSync` surfaces `invalidate`; `useClientSyncRhythm`＋`shared/sync/syncInvalidate`; poll helpers in `syncScope`
- Details／trade-offs: ADR 103
