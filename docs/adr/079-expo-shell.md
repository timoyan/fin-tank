# ADR 079: Expo mobile shell

**Date**: 2026-09-27
**Status**: Accepted

## Context

After 078, the monorepo needed a native boot target before login/finance work — without coupling to the web React tree.

## Decision

1. **`apps/mobile` (`@fin-tank/mobile`)** via Expo blank-typescript; root `yarn mobile` → workspace start.
2. **Separate React/RN/Expo deps** with `hoistingLimits: "workspaces"` so Expo is not forced onto web’s React pin.
3. **Placeholder App** showing 「Fin Tank」 with local color constants copied from web tokens (solid `surfaceRaised`, not CSS gradients).
4. **No** sign-in, `/api`, or shared web UI. Root typecheck/test/fallow stay web-only; ignore Expo build dirs. Validate via Expo Go / Android emulator — no Xcode/prebuild required here.

## Consequences

- **Positive**: Native entry exists without blocking web CI.
- **Negative**: Token copy can drift until a later shared-tokens package (YAGNI now).
