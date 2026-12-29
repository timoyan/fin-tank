# ADR 017: 帳戶設定左右分欄與列級「⋯」

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

設定→帳戶在窄 drawer 內堆疊表單與列表，編輯／危險操作入口不一致。需加寬殼層與左右分欄，不改資金模型或 sync。

## Decision

1. **殼層** — 桌機一律加寬 `.settings-drawer-panel`（全分頁共用）。
2. **帳戶分頁** — 左建立／編輯、右銀行｜其他列表；窄螢幕單欄堆疊。
3. **列操作** — 常駐「編輯」＋「⋯」收納停用／刪除（可觸控）。
4. **結構** — 留 `manage-funding`；Banks／Other 拆表單區／列表區子區塊；不改 store API。

## Consequences

- **Positive**: 編輯與列表並置；危險操作收納。
- **Negative**: 全設定分頁一起變寬；列選單實作後由 018 與分類頁統一視覺。
