# ADR 105: Shared members／participants dedicated reads

**Date**: 2026-09-26  
**Status**: Accepted  

## Context

After P4／103 omitted most shared catalog dumps from sync pull, four residual entity arrays still arrived via pull: `ledgerMembers`／`ledgerParticipants`／`portfolioMembers`／`portfolioParticipants`. UI surfaces (expense party pickers, members panels, dashboard／workspace) treated Zustand as sole roster truth. Cold cache after omit would leave empty parties even though per-container management GETs already existed.

## Decision

1. **Reuse per-container GETs** — `GET /api/ledgers/:id/members|participants` and `GET /api/portfolio-books/:id/members|participants` are the dedicated read path. Wire `queryKeys.shared.ledgers|portfolio.members|participants(id)`. Optional client batch via `useQueries` capped at 5 (mirror capital／expenses).
2. **Participants GET includes tombstones** — Soft-deleted guests (`is_deleted = 1`) return for LWW overlay; active pickers filter them out. Members remain hard-delete snapshots (absence = removed).
3. **Composite-key merge＋server-authoritative presence** — `mergeMemberRosterRows` keys on `container:user_id`. On query success, start from server; overlay store only for matching keys with newer `updated_at`; **drop store-only keys** so empty／removal wins (plain `mergeLwwRows` would resurrect store when server `[]`).
4. **Omit four keys from sync pull** — Leave empty `data` arrays like other P4 omissions. Extend settle probes to the four tables; hard member DELETE bumps container `updated_at` so probes still fire. Invalidate via existing `ledgers`／`portfolio` domains — no parallel dirty channel.
5. **Remap call sites** — Expense form、`LedgerMembersPanel`／`PortfolioMembersPanel`、dashboard／workspace／related strips use `useMerged*` facades gated by `useSharedReadsEnabled`. Writes keep existing invite／PATCH／DELETE APIs then invalidate query keys.
6. **Out of scope** — `portfolio_dirty`, invest slim, watermark, invite UX redesign, Expo UI remap.

## Consequences

- **Positive**: Cold-cache＋settled shared reads populate parties／rosters without a second manual sync; sync pull no longer ships membership dumps; LWW overlay still covers in-flight writes.
- **Negative**: Multi-container strips beyond the batch cap of 5 need selection／focus to fill; members panel still runs an imperative refresh for invites／owner actions alongside RQ.
- **Follow-ups**: Optional invest slim／RQ persist (see [docs/react-query-read-model.md](../react-query-read-model.md)).
