# ADR 054: Design System 穩定化與硬編碼清除

**Date**: 2026-09-27
**Status**: Accepted

## Context

以 `src/index.css` `:root` 的 `--ft-*` 為 SSOT，補齊 token 與共用 class，全站將裸 hex／rgba 改為 `var(--ft-*)`，粉紅／紫统一 ocean cyan，收斂 feature `*Styles.ts` 至 `shared/ui`，並修訂 constitution VI 與 living docs／agent 規則。提供 `check-no-hardcoded-colors` 防回歸。 **Note**: 程式變更已於 Cursor Plan 路徑落地；本 plan 為 Spec Kit 回填，與實作對齊。

## Decision

1. **Scope 1** — 以 `src/index.css` `:root` 的 `--ft-*` 為 SSOT，補齊 token 與共用 class，全站將裸 hex／rgba 改為 `var(--ft-*)`，粉紅／紫统一 ocean cyan，收斂 feature `*Styles.ts` 至 `shared/ui`，並修訂 constitution VI 與 living docs／agent 規則。提供 `check-no-hardcoded-colors` 防回歸。

2. **Scope 2** — **Note**: 程式變更已於 Cursor Plan 路徑落地；本 plan 為 Spec Kit 回填，與實作對齊。

## Consequences

- **Positive**: 以 `src/index.css` `:root` 的 `--ft-*` 為 SSOT，補齊 token 與共用 class，全站將裸 hex／rgba 改為 `var(--ft-*)`，粉紅／紫统一 ocean cyan，收斂 feature `*Styles.ts` 至 `shared/ui`，並修訂 constitution VI 與 living docs／agent 規則。提供 `check-no-hardcoded-colo
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
