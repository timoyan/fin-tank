# ADR 062: PWA manual update prompt

**Date**: 2026-09-27
**Status**: Accepted

## Context

`registerType: "autoUpdate"` plus top-level `self.skipWaiting()` could refresh the PWA while the user was mid-edit, interrupting ledger and form flows.

## Decision

1. **Prompt registration**: VitePWA `registerType: "prompt"`.
2. **Explicit skipWaiting**: `sw.ts` listens for `SKIP_WAITING` messages; no automatic `skipWaiting` on install.
3. **`pwaUpdate` module**: `usePwaUpdate()` / `registerSW` with `onNeedRefresh`; `AppHeader` shows 「，請點擊此處更新」 beside the brand when `needRefresh`.
4. **Keep checking**: visibility / online / ~30 min polling continue to detect updates.

## Consequences

- **Positive**: Users choose when to reload; no surprise mid-session refresh.
- **Negative**: Stale tabs stay on old builds until the user taps update; ops must rely on the header affordance being visible.
