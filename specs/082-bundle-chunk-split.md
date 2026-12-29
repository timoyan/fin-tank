# Feature Specification: Bundle Chunk Splitting & Initial Load Optimization

**Feature ID**: 082
**Created**: 2026-09-13
**Status**: Implemented

## 1. Overview & Requirements

### Context
The Vite 8 production build emitted a single 551 kB (minified) / 156 kB (gzip) `index-*.js` chunk that blocked initial render, triggering a build warning and slowing time-to-interactive on mobile. This was caused by `useOAuthAuthorizeReturn.ts` statically importing `@/pages/oauth`, pulling the OAuth consent page into the synchronous entry bundle, and lack of `manualChunks` configuration.

### Functional Requirements
- **FR-001**: The build MUST NOT produce any chunk exceeding 500 kB (minified) without raising `chunkSizeWarningLimit`.
- **FR-002**: The app entry point (code loaded before user interaction) MUST be under 200 kB gzip.
- **FR-003**: Each top-level route MUST load its own separate chunk on first navigation to that route.
- **FR-004**: Shared vendor code MUST be extracted into stable vendor chunks.
- **FR-005**: The `@ark-ui/react` and `styled-system` CSS/JS MUST be in a separate chunk.
- **FR-006**: The `useOAuthAuthorizeReturn` hook MUST NOT statically import `@/pages/oauth`.
- **FR-007**: The PWA Service Worker precache manifest MUST include all chunks produced after splitting.

### Success Criteria
- `yarn build` completes with zero "chunk is larger than 500 kB" warnings and zero `[INEFFECTIVE_DYNAMIC_IMPORT]` warnings.
- The entry JS chunk in `dist/assets/` is under 200 kB gzip (achieved: ~99 kB).
- Time to login form interactive is reduced.

## 2. Data Model
No data model changes.

## 3. API Contracts
No API contracts changes.

## 4. Architecture & ADR Link
- **Architecture**: Separated vendor chunks into `vendor-react` (React ecosystem), `vendor-ui` (Ark UI, Lucide), and `vendor-state` (Zustand). Extracted session utilities (`stashOAuthAuthorizeReturn`, `consumeOAuthAuthorizeReturn`) to a new `shared/oauth/oauthSession.ts` to remove static dependency on page-tier code from app-tier hooks.
- **ADR**: See [ADR 082: Bundle Chunk Splitting](../docs/adr/082-bundle-chunk-split.md)
