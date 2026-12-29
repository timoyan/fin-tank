# ADR 112: Heal-only GET sync

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

After 109–111, co-edit and multi-device freshness use WS → direct invalidate, and WS-healthy clients skip timed shared poll／repeat `/share` sync. Write-triggered and personal-focus sync still always GET `/api/sync` before push, even when pull no longer feeds reads.

## Decision

1. **`skipPull` on `runClientSync`** — When true (and no explicit `pullSince`), omit the GET loop; still run personal-scope schedules and POST outbound when present.
2. **Healthy write path** — `bindSyncOnWrite` passes `skipPull: true` iff `isLedgerPushWsConnected()`.
3. **Healthy personal focus** — Skip the focus sync call entirely (no GET／no focus-only push); write path owns upload.
4. **Heal GET retained** — Boot `all`, go-online `all`, `/share` heal (`pullSince: 0`), force resync (`skipPush`), and any sync while WS down keep GET.
5. **Settle** — Push-only returns a present `invalidate` list (outbound domains after successful push, or `[]`) so settle does not scope-wipe; first settle still only opens the reads gate.
6. **Out of scope** — Empty `data.*` stripping, watermark／version map, removing `/share` heal, server GET removal.

## Consequences

- **Positive**: Fewer redundant sync GETs on the happy path; push＋dirty invalidate remain the read refresh path when WS is up.
- **Negative**: Missed personal dirty while WS “healthy” but notify failed still waits for write／boot／go-online heal; focus no longer heals that gap when connected.
- **Follow-ups**: Strip empty `data.*`（113 done）; optional watermark（114 done） — see [docs/react-query-read-model.md](../react-query-read-model.md).
