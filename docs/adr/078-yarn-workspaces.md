# ADR 078: Yarn workspaces monorepo layout

**Date**: 2026-09-27
**Status**: Accepted

## Context

The repo was a single package; adding native and isolating the presence worker needed a workspace root without breaking today’s script names or local D1 persist.

## Decision

1. **Yarn 4 workspaces** `apps/*` + `packages/*`.
2. **`apps/web` (`@fin-tank/web`)**: Pages SPA, `functions/`, Panda, Playwright, Wrangler Pages.
3. **`apps/presence` (`@fin-tank/presence`)**: move from `workers/user-presence`; `UserPresence` class stays under `apps/web/functions/durable-objects/` and is re-exported.
4. **Root scripts keep names** and forward to workspaces; runtime deps move to web; root keeps Biome/Husky/etc.
5. **Persist + `sql/` stay at repo root**; Fallow patterns prefix `apps/web/src`; Vitest/Panda live in web. No RN and no `packages/api` in this feature.

## Consequences

- **Positive**: Room for mobile/packages; familiar yarn commands.
- **Negative**: Paths/`@/`/`#fn/` are package-local — docs and tooling must remember `apps/web` cwd.
