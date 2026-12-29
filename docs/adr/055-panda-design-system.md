# ADR 055: Panda Design System SSOT

**Date**: 2026-09-27
**Status**: Accepted

## Context

以 `theme/ft-token-values.ts` 為 raw SSOT，經 Panda codegen 發出 `--ft-*`、recipes（含 `appSelect`）、legacy BEM globalCss；`AppSelect` 改 slot recipe；關掉預設 preset；constitution VI 1.1.0→1.2.0。延續並 supersede 054「Panda 僅鏡像」條款。 **Note**: 程式已落地；本 plan 為 Spec Kit **retroactive backfill**，與實作對齊。

## Decision

1. **Scope 1** — 以 `theme/ft-token-values.ts` 為 raw SSOT，經 Panda codegen 發出 `--ft-*`、recipes（含 `appSelect`）、legacy BEM globalCss；`AppSelect` 改 slot recipe；關掉預設 preset；constitution VI 1.1.0→1.2.0。延續並 supersede 054「Panda 僅鏡像」條款。

2. **Scope 2** — **Note**: 程式已落地；本 plan 為 Spec Kit **retroactive backfill**，與實作對齊。

## Consequences

- **Positive**: 以 `theme/ft-token-values.ts` 為 raw SSOT，經 Panda codegen 發出 `--ft-*`、recipes（含 `appSelect`）、legacy BEM globalCss；`AppSelect` 改 slot recipe；關掉預設 preset；constitution VI 1.1.0→1.2.0。延續並 supersede 054「Panda 僅鏡像」條款。
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
