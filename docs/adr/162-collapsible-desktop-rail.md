# ADR 162: Collapsible Desktop Navigation Rail

- **Status**: Accepted
- **Date**: 2026-12-27
- **Feature**: `162-collapsible-desktop-rail` ([living spec](../../specs/162-collapsible-desktop-rail.md))

## Context

In the desktop shell (`>= 768px`, `AuthenticatedShell` + `AppHeader`), the left navigation rail was fixed at `220px`. On compact desktop viewports (`768px`–`1023px`, such as split-screen windows or landscape tablets) or dense multi-column workspaces, a fixed `220px` rail consumed significant horizontal space without a way to collapse it.

## Decisions

1. **Threshold-crossing `matchMedia` auto-collapse/expand (`useCollapsibleRail`)**:
   - Added `apps/web/src/widgets/app-header/model/useCollapsibleRail.ts` using `window.matchMedia("(max-width: 1023px)")` (with `window.innerWidth < 1024` fallback when `matchMedia` is absent).
   - Initial rail state is collapsed below `1024px` and expanded at `>= 1024px`.
   - Subscribing to `MediaQueryList` `change` events automatically collapses the rail when shrinking across `< 1024px` and automatically expands when widening across `>= 1024px`, while preserving manual toggles during same-side resizes and avoiding continuous `resize` re-renders.
   - Deliberately kept rail state ephemeral (viewport-driven) rather than persisted in `localStorage`, so reloading or resizing always aligns with the current window width.
2. **Icon-only `64px` collapsed strip instead of `0px` overlay drawer**:
   - Collapsing transitions `<header className="ft-rail">` from `220px` to `64px` (`180ms ease`, disabled under `prefers-reduced-motion: reduce`), reclaiming `156px` while preserving 1-click access to all 7 workspace destinations, quick search, settings, exchange rates, live sync status, PWA update prompt, and logout.
   - Reused existing `lucide-react` icons (`18px`), `--ft-*` design tokens (`--ft-rail`, `--ft-on-rail`, `--ft-text`, `--ft-success`, `--ft-danger`), `>= 44px` hit targets, `aria-expanded`, `aria-label`, and `title` tooltips.
   - In collapsed mode, the「共享」heading becomes a subtle hairline divider and the user block becomes a surrogate-pair-safe circular initial badge with full nickname/email `title`.

## Consequences

- **Positive**: Desktop workspaces reclaim `156px` on demand or automatically below `1024px`, zero new npm dependencies, zero backend/schema changes, and full FSD slice cohesion inside `apps/web/src/widgets/app-header/`.
- **Trade-offs**: Manual collapse/expand does not persist across full page reloads by design so the `1024px` auto-collapse/expand rule stays predictable.
