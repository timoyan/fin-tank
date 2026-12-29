# 019 編輯科目類型帶入與落盤

Living spec for AI context. ADR: [docs/adr/019-fix-edit-subject-type.md](../docs/adr/019-fix-edit-subject-type.md)

## Overview & Requirements

修分類編輯時類型下拉未帶入；進入編輯同步類型狀態；可改類型並落盤；名稱無效仍可單獨寫類型；離開編輯重設為「支出」。

| ID | Requirement |
|----|-------------|
| FR-001 | 編輯帶入該科目 type |
| FR-002 | 儲存可更新 type／name（`updateCategoryItem`） |
| FR-003 | 取消／離開重設新增預設支出 |
| FR-004 | 不回溯改寫歷史流水類型 |

## Data Model

既有 category item：`type` 可更新。

## API Contracts

`edit-subject-form`（表單狀態＋store 寫入）。

## Architecture & ADR Link

- `CategoryGroupsPanel` 狀態同步；finance store update action；RTL 覆蓋

Full decision record: [docs/adr/019-fix-edit-subject-type.md](../docs/adr/019-fix-edit-subject-type.md).
