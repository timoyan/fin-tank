# ADR 066: React 19 modernization

**Date**: 2026-09-27
**Status**: Accepted

## Context

The SPA was on React 19 but still used legacy patterns (`forwardRef`, `Context.Provider`, ad-hoc async form state) that block idiomatic APIs and future Compiler-friendly shapes.

## Decision

1. **Refs**: Components take `ref` as a normal prop; drop `forwardRef` wrappers where modernized.
2. **Context**: Render `<Context value={…}>` instead of `<Context.Provider>`.
3. **Actions**: Auth / OAuth consent (and similar) move to `useActionState` / action-driven pending+error; buttons sync disabled/loading to action status.
4. **Document metadata**: Route views declare `<title>` / `<meta>` in-tree.
5. **Compiler readiness**: Build stays Vite+PWA+Panda-compatible; Compiler adoption is phased, not a hard cutover in this slice.
6. **Compatibility**: Tests, mobile layout, and design tokens must keep working.

## Consequences

- **Positive**: Less boilerplate; forms share pending/error plumbing; metadata colocated with routes.
- **Negative**: Gradual migration surface; mixed old/new patterns may remain until later sweeps.
