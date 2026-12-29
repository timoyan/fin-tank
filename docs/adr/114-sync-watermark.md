# ADR 114: Optional sync pull watermark（versions）

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

After P4–113, sync GET returns `invalidate[]` plus sparse `data`. Coarse `since`／`last_sync_time` still drives probes, so a domain can keep appearing in `invalidate` even when its high-water has not advanced past what the client already applied.

## Decision

1. **Refine invalidate, keep `since`** — Optional per-domain `versions` (high-water, typically `MAX(updated_at)`) on GET response; client MAY echo last-seen map on the next GET. Omit request `versions` → legacy behavior vs `since`.
2. **Probes** — `EXISTS` → `MAX(updated_at)` (null = not dirty vs `since`). Response `versions` built from those maxima; heal (`since === 0`) fills scope domains from `serverTime`.
3. **Filter** — Incremental + client versions: include domain iff server high-water > client value (and dirty vs `since`). Heal ignores client versions for invalidate membership.
4. **Transport** — URL query `versions=<url-encoded JSON>`; oversize payload ignored.
5. **SPA** — Persist `sync_domain_versions` on finance store; send on GET; merge response after pull; skipPull (112) does not GET／exchange versions.
6. **Out of scope** — Replacing `since`; D1 migrations; shared-only watermark tables; changing 112／113 cadence／sparse `data`.

## Consequences

- **Positive**: Fewer unnecessary RQ invalidates when `since` is coarse but a domain’s high-water is unchanged.
- **Negative**: Slightly larger GET URL／probe cost (`MAX` vs `EXISTS`); clients must tolerate optional map.
- **Follow-ups**: None required for this ladder slice — see [docs/react-query-read-model.md](../react-query-read-model.md).
