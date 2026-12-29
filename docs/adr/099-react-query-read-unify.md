# ADR 099: Unify personal reads on TanStack Query

**Date**: 2026-09-24  
**Status**: Accepted  

## Context

Personal projection GETs (`transactions`, `stats/year`／`invest-year`／`calendar`／`recent`／`net-worth`) had mixed fetch stacks: `useReconcileGetQuery`＋epoch, inline `useEffect`+`api.get`, and ad-hoc keys. That blocked a single invalidate vocabulary for sync settle and for later P4 invalidate-only pull. Catalog／shared list reads still correctly live in Zustand sync merge.

## Decision

1. **Shared `queryKeys.personal`** — factory in `apps/web/src/shared/api/queryKeys.ts` covering transactions list, year／invest-year／calendar／recent／net-worth under prefix `["personal"]`.
2. **`usePersonalGetQuery`** — TanStack `useQuery` wrapper with `keepPreviousData`, ~400ms delayed loading on refetch, last-good on error; call sites keep their `map`／error copy.
3. **Invalidate on sync settle** — `useClientSyncRhythm` mutation `onSuccess` calls `invalidateQueries({ queryKey: ["personal"] })` when scope is `personal` or `all` (not `ledgers`-only).
4. **Transaction list** — migrates to `useQuery`＋same keys; keeps optimistic local patch + post-write sync wait (not a second key scheme).
5. **Cache-first QueryClient defaults** (`app/main.tsx`) — `staleTime: Infinity`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false`. Remount／tab／focus／network blip alone must not refetch; refresh happens only after explicit `invalidateQueries` (typically sync settle after write, WS-driven sync, focus sync, or online/boot sync). Rates keep their own `refetchInterval`.
6. **Out of scope** — no new HTTP routes／response fields; no catalog／shared list migration; rates rename optional; RQ persist deferred.

## Consequences

- **Positive**: One key vocabulary for invalidate-after-sync and future P4; last-good UX preserved; backend contracts unchanged; nav between overview／personal does not re-hit catalog GETs while cache holds.
- **Negative**: Transaction list still mixes optimistic store patches with RQ cache (extra cancel／invalidate edges); `useSyncReconcileEpoch` may linger unused until a cleanup pass; unused queries still GC after default `gcTime`（cold remount after long idle may fetch again）.
- **Follow-ups**: P1 catalog read APIs; P4 invalidate-only sync payload (same keys).
