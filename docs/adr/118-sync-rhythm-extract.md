# ADR 118: Extract sync rhythm pure helpers

**Date**: 2026-10-02  
**Status**: Accepted  

## Context

`useClientSyncRhythm.ts` (~483) mixed React orchestration (boot, WS dirty, focus／poll, `/share` heal) with pure rules for sync input coalesce and RQ＋store poll snapshots. Health forbade rewriting watermark／WS invalidate／skipPull; the goal was readability only.

## Decision

1. **`clientSyncRhythmHelpers.ts`** — pure: `cachedCatalogRows`, `sharedPollInputs`, `hasFinanceQuerySuccessCache`, `resolveSyncScope`, `resolveSkipPull`, `buildSyncMutationInput`, `mergePendingSyncInput`.
2. **Thin hook** — keep effects／mutation／`triggerSync` orchestration; re-export `sharedPollInputs`／`hasFinanceQuerySuccessCache` for existing test imports.
3. **Behavior freeze** — no change to sync protocol, invalidate domains, heal flags, or skipPull when WS connected.
4. **Out of scope** — sharing product-tree converge; rewriting `runClientSync`; restoring `processes/`.

## Consequences

- **Positive**: Coalesce／scope rules unit-testable without mounting the full rhythm hook.
- **Negative**: One hop from hook file to helpers when tracing poll inputs.
- **Follow-ups**: optional sharing third cut (Drawer／members-revoke factory); otherwise product work.
