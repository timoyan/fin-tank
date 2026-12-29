# ADR 019: 編輯科目類型帶入與可改類型落盤

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

分類與科目編輯時左側「類型」下拉未帶入該科目類型；store 僅有 `renameCategoryItem`，無法寫 `type`。需修帶入並允許編輯改類型。

## Decision

1. **根因修** — 進入編輯時同步 `newCatType`（或等價）；離開編輯後類型重設為新增預設「支出」。
2. **Store** — 新增／擴充 `updateCategoryItem` 可更新 `type`／`name`；名稱無效時仍可單獨寫類型。
3. **測試** — RTL：帶入／改類型儲存／取消／離開重設。
4. **範圍** — 歷史流水類型語意不回溯改寫；沿用 018 分欄 UI。

## Consequences

- **Positive**: 編輯表單狀態正確；類型可落盤。
- **Negative**: 舊流水仍依寫入當下類型；不自動重分類歷史。
