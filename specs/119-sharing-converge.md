# 119 Sharing converge

Living spec for AI context. ADR: [docs/adr/119-sharing-converge.md](../docs/adr/119-sharing-converge.md)

## Overview & Requirements

Second sharing cut after 067: parameterize SPA invite／member／participant API, Members panel controller, and thin backend invites factory. Behavior freeze; tables and public HTTP paths stay split by container kind.

| ID | Requirement |
|----|-------------|
| FR-001 | `createSharingContainerApi(kind, labels)` for invites＋members＋participants |
| FR-002 | Feature export names／import paths stay (`createLedgerInvite`, …) |
| FR-003 | Both Members panels use `useShareMembersController` |
| FR-004 | Invites GET／POST via `#fn/sharing` `createInviteHandlers` |
| FR-005 | No new routes／schema／sync／WS／role-matrix changes |
| FR-006 | Drawers／ShareLayout out of scope |
| FR-007 | Health cut #4 marked done |
| FR-008 | Sharing／members tests stay green |

**Success**: Tests green（SC-001）; thin feature APIs（SC-002）; no duplicated panel orchestration（SC-003）; thin invite routes（SC-004）; health accurate（SC-005）.

**Out of scope**: Unify invite URL formats; merge Drawer trees; members／revoke backend factory; schema merge.

## Data Model

No D1／migration change. Invite／member／participant tables remain per-kind (`ledger_*`／`portfolio_*`).

## API Contracts

SPA (`@/shared/sharing`): `createSharingContainerApi`, `useShareMembersController`, existing `sharingContainerPath`／`sharingInviteAcceptPath`.

Backend (`#fn/sharing`): `createInviteHandlers(config)` → `{ onRequestGet, onRequestPost }`.

Public paths unchanged: `/api/ledgers/:id/…`, `/api/portfolio-books/:id/…`, accept paths.

## Architecture & ADR Link

```text
apps/web/src/shared/sharing/
├── containerApi.ts
├── useShareMembersController.ts
├── httpPaths.ts / writeAccess.ts / types.ts
└── index.ts
apps/web/functions/lib/sharing/
└── inviteHandlers.ts
features/*/api/*InviteApi.ts          # thin wrappers
features/*/ui/*MembersPanel.tsx       # adapter + domain UI
functions/api/.../invites.ts          # thin route entry
```

Full decision record: [docs/adr/119-sharing-converge.md](../docs/adr/119-sharing-converge.md).
