# ADR 004: Finance Store Selector 慣例

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

003 backlog S1：UI 對 `useFinanceStore` 訂閱面偏寬、慣例分散，無關實體變更易觸發重渲染。繼承「單一 SOT」決策；只治理訂閱／selector，不拆多 store、不改 sync 語意。

## Decision

1. **文件慣例** — `docs/store.md` 訂閱／selector 專節：優先窄 selector、`useShallow`、action 與資料分離、禁止無必要整包 `SystemState`。
2. **收窄 ≥5 高頻點** — 總覽／水箱／流水／月報／排程或投資／貸款等；行為等價。
3. **熱點清冊** — specs／作用中文件記錄改前／改後訂閱摘要，供後續 PR 對照。
4. **工具** — 既有 `zustand/shallow`；不引入新狀態庫。

## Consequences

- **Positive**: 訂閱面可審閱；無關更新較不易重渲染。
- **Negative**: 不量化重渲染次數；跨域投影仍需最小合法訂閱集。
