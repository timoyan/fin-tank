# ADR 082: Bundle Chunk Splitting

**Date**: 2026-09-13
**Status**: Accepted

## Context
The Vite 8 production build emitted a single 551 kB (minified) / 156 kB (gzip) `index-*.js` chunk that blocked initial render, triggering a build warning and slowing time-to-interactive on mobile. Two concurrent issues worsened the chunk:
1. `useOAuthAuthorizeReturn.ts` statically imported `@/pages/oauth`, pulling the OAuth consent page into the synchronous entry bundle and making `App.tsx`'s `lazy()` wrapper ineffective.
2. There was no `manualChunks` configuration to separate vendor libs and UI primitives from app logic.

## Decision
1. **Extract Session Utilities**: Move `stashOAuthAuthorizeReturn()` and `consumeOAuthAuthorizeReturn()` out of `AuthorizeConsentPage.tsx` and into a new file `apps/web/src/shared/oauth/oauthSession.ts`. This allows app-tier hooks to import these session utilities without pulling in UI page code.
2. **Configure manualChunks**: Add `manualChunks` configuration in `vite.config.ts` to separate large dependencies into three stable vendor chunks: `vendor-react`, `vendor-ui`, and `vendor-state`.

## Consequences
- **Positive**: The entry bundle size is reduced to ~365 kB minified / ~99 kB gzip, improving initial load performance. Build warnings are eliminated.
- **Negative**: Adds slight manual configuration overhead to `vite.config.ts` for managing chunking of new large dependencies in the future.
