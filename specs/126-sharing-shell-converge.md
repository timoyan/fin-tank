# 126 Sharing shell converge

Living spec for AI context. ADR: [docs/adr/126-sharing-shell-converge.md](../docs/adr/126-sharing-shell-converge.md)

## Overview & Requirements

Third sharing convergence cut (after `067` and `119`): extract shared list/detail-header UI shells (giving shared portfolio books open/closed filtering parity) and extract `#fn/sharing` route factories for `members` (`GET`/`PATCH`/`DELETE`) and `invites/:id/revoke` (`POST`), while keeping D1 tables split and sync/WS semantics unchanged.

| ID | Requirement |
|----|-------------|
| FR-001 | `@/shared/ui` provides `ShareBooksPanelShell` & `ShareDetailHeaderShell` (`--ft-*` tokens, pure props) |
| FR-002 | `LedgerBooksPanel` & `PortfolioBooksPanel` compose `ShareBooksPanelShell` with `open`/`closed` switch & read-only closed selection |
| FR-003 | `LedgerBooksDrawerHeader` & `PortfolioBookSelectedHeader` compose `ShareDetailHeaderShell` with frozen feature exports |
| FR-004 | `#fn/sharing` provides `createMemberHandlers` (`GET`/`PATCH`/`DELETE`, owner guards, container `updated_at` bump on delete, `waitUntil` `notifyDirty`) |
| FR-005 | `#fn/sharing` provides `createInviteRevokeHandler` (`404`/`400 Invite is not pending`, `AND status = 'pending'` UPDATE, `{ success: true, id, status: "revoked" }`) |
| FR-006 | `ledgers` & `portfolio-books` `members.ts` / `revoke.ts` become thin config routes; D1 tables & sync/WS unchanged |
| FR-007 | Add `PortfolioBooksPanel.test.tsx` (closed filter switch/select) & A4 Workers API tests (`members`/`revoke`) |
| FR-008 | Sync `docs/ui-kit.md`, `docs/codebase-health.md`, `docs/task.md` (& `testing.md` / `roadmap.md` / `fsd.md`) |

**Success**: Thin route adapters (`SC-001`); shared panel/header shells with closed portfolio filter (`SC-002`); frontend DOM + Workers A4 tests green (`SC-003`); static checks clean (`SC-004`); living docs aligned, zero schema/sync/WS drift (`SC-005`).

**Out of scope**: Merge `ledger_*` and `portfolio_*` D1 tables; alter sync watermark / WebSocket semantics; converge `participants` routes or domain detail panels.

## Data Model

No D1 schema or migration changes. Split tables remain unchanged (`ledgers`, `ledger_members`, `ledger_invites`, `portfolio_books`, `portfolio_members`, `portfolio_invites`).

- **`MemberTableName`**: `"ledger_members" | "portfolio_members"` (`apps/web/functions/lib/sharing/types.ts`)
- **`ContainerTableName`**: `"ledgers" | "portfolio_books"` (`apps/web/functions/lib/sharing/types.ts`)
- **`MemberHandlersConfig<TMember extends MemberLike>`**: `paramKey`, `idRequiredMessage`, `membersTable`, `containerTable`, `idColumn` (`"ledger_id" | "book_id"`), `requireMembership`, `isMemberRow: (value: TMember | Response) => value is TMember`, `isValidRole`, `notifyDirty`, `jsonError`.
- **`InviteRevokeHandlerConfig<TMember extends MemberLike>`**: `paramKey`, `idsRequiredMessage`, `table`, `idColumn`, `requireMembership`, `isMemberRow`, `jsonError`.

## API Contracts

### Backend (`#fn/sharing`)
- **`createMemberHandlers(config)`** → `{ onRequestGet, onRequestPatch, onRequestDelete }` (`PagesFunction<MemberHandlerEnv>`):
  - `GET /api/{ledgers|portfolio-books}/:id/members`: requires `"viewer"` membership; returns `{ members }` joined with `users(nickname, email)`.
  - `PATCH /api/{ledgers|portfolio-books}/:id/members`: requires `"owner"` + `canManageInvites`; validates non-null object JSON with string `user_id` & `role` (`400 "Invalid role or user_id"`), blocks empty/owner/missing (`400`/`404`), updates role + `updated_at`, dispatches `notifyDirty`.
  - `DELETE /api/{ledgers|portfolio-books}/:id/members?user_id=<id>`: requires `"owner"` + `canManageInvites`; guards missing/owner (`404`/`400`), deletes member row, bumps container `updated_at`, dispatches `notifyDirty`, returns `{ success: true, removed }`.
- **`createInviteRevokeHandler(config)`** → `PagesFunction<Env>`:
  - `POST /api/{ledgers|portfolio-books}/:id/invites/:inviteId/revoke`: requires `"owner"` + `canManageInvites`; `404 "Invite not found"`, `400 "Invite is not pending"`, updates `WHERE ... AND status = 'pending'`, returns `{ success: true, id: inviteId, status: "revoked" }`.

### Frontend (`@/shared/ui`)
- **`ShareBooksPanelShell`** (`ShareBooksPanelShellProps`, plus exported `shareCardStatusOpenStyle` & `shareCardStatusClosedStyle`): header, create trigger, `loadError`, subtitle, `<fieldset aria-label={filterGroupLabel}>` `"進行中（n）"` / `"{closedFilterLabel}（n）"`, contained-scroll list, open/closed empty states.
- **`ShareDetailHeaderShell`** (`ShareDetailHeaderShellProps`): responsive compact mobile inline bar (`minHeight: 44` back button) + desktop header with unified close/reopen `ownerStatusAction` buttons.
- Preserved exports: `LedgerBooksPanel`, `LedgerBooksDrawerHeader` (`@/features/manage-ledgers`); `PortfolioBooksPanel`, `PortfolioBookSelectedHeader` (`@/features/manage-portfolio-books`).

## Architecture & ADR Link

```text
apps/web/src/shared/ui/
├── ShareBooksPanelShell.tsx
└── ShareDetailHeaderShell.tsx
apps/web/src/features/manage-ledgers/ui/
├── LedgerBooksPanel.tsx
└── LedgerBooksDrawerHeader.tsx
apps/web/src/features/manage-portfolio-books/ui/
├── PortfolioBooksPanel.tsx
├── PortfolioBooksPanel.test.tsx
└── PortfolioBookSelectedHeader.tsx
apps/web/functions/lib/sharing/
├── types.ts / index.ts
├── memberHandlers.ts
└── inviteHandlers.ts
apps/web/functions/api/{ledgers/[ledgerId],portfolio-books/[bookId]}/
├── members.ts
└── invites/[inviteId]/revoke.ts
```

Full decision record: [docs/adr/126-sharing-shell-converge.md](../docs/adr/126-sharing-shell-converge.md).
