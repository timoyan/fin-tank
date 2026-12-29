# ADR 068: App lifecycle hooks

**Date**: 2026-09-27
**Status**: Accepted

## Context

Post-login behavior (session bind/logout, sync rhythm, invite deep links, OAuth return) lived as an inseparable list inside `App.tsx`, hard to test and easy to regress.

## Decision

1. **Split concerns under `src/app/`**: session, sync rhythm, invite deep link, OAuth return — each independently testable.
2. **`App` only composes**: mounts hooks + mobile/desktop shells + routes; no restored `processes/` tree; no second Zustand store.
3. **Logout freeze**: Clear **current** account finance cache + memory state + credentials only — not other accounts’ caches, amount prefs, legacy flags, PWA static cache, or remote data.
4. **One merge**: Ship session → sync → invite/OAuth in order on one PR; behavior must stay equivalent.

## Consequences

- **Positive**: Lifecycle rules are unit-testable without mounting the whole app.
- **Negative**: Composition order in `App` still matters; docs must say these live in app layer, not a parallel tree.
