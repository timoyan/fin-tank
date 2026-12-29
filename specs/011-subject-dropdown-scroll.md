# 011 PersonalCategorySelect 與 TankSummary 捲動

Living spec for AI context. ADR: [docs/adr/011-subject-dropdown-scroll.md](../docs/adr/011-subject-dropdown-scroll.md)

## Overview & Requirements

統一個人科目選擇於 `entities/category` 的 `PersonalCategorySelect`（filter／payment）；已知個人科目入口遷移至此。垂直捲動下移到 `TankSummary` 列表，標題／淨資產固定。

| ID | Requirement |
|----|-------------|
| FR-001 | Public API：群組、「未分類」、`名稱 (收入\|支出)` |
| FR-002 | filter 有「全部」；payment 無「全部」、同科目集 |
| FR-003 | 個人科目 call site 全遷移；ledger 科目獨立 |
| FR-004 | 捲動容器在 TankSummary 銀行／其他列表 |

## Data Model

無新表。讀 finance store 個人 `categories`／`groups`。

## API Contracts

`personal-category-select`、`call-site-inventory`。

## Architecture & ADR Link

- Entity 窄訂閱；群組建構純函式；`PersonalLayout` 不再外層捲動水箱

Full decision record: [docs/adr/011-subject-dropdown-scroll.md](../docs/adr/011-subject-dropdown-scroll.md).
