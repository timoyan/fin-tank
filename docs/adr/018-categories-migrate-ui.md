# ADR 018: 分類科目左右分欄、遷移與列操作語言

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

分類／科目管理需對齊帳戶的左右分欄與列操作；科目搬群組不得傷害關聯流水；「編輯／⋯」視覺需跨帳戶／分類／群組列統一。

## Decision

1. **版面** — 桌機左右分欄（群組／科目）；複用帳戶 layout 語意。
2. **遷移** — 單筆只改 `group_id`；拒絕同名／系統／無目標；驗證純函式。
3. **列操作** — 「編輯」＝低調次要文字鈕；「⋯」＝`RowOverflowMenu`（ghost／menu）；帳戶列表、科目列、左側群組選擇列共用。
4. **範圍** — 不新開視覺品牌；沿用 `ft-btn--ghost`／`ft-btn--menu`。

## Consequences

- **Positive**: 設定 IA 一致；遷移不碰關聯 tx。
- **Negative**: 視覺統一靠共用元件／CSS，漏接 call site 會漂移。
