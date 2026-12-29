# 020 共享帳本科目範本

Living spec for AI context. ADR: [docs/adr/020-ledger-category-templates.md](../docs/adr/020-ledger-category-templates.md)

## Overview & Requirements

個人 CRUD 帳本科目範本（名稱＋有序科目名清單）；新建帳本可套用（未選→系統種子；失效擋建立）；owner 可另存現有帳本科目為範本。Personal sync＋D1 新表；套用物化獨立 `ledgerCategories`。

| ID | Requirement |
|----|-------------|
| FR-001 | 範本 CRUD（個人） |
| FR-002 | 新建可選套用；失效擋建立 |
| FR-003 | 套用 → 新 id 的 ledgerCategories |
| FR-004 | Owner 另存（僅 Categories 面板） |

## Data Model

| Entity | Notes |
|--------|--------|
| ledger category template | 個人；names 有序 |
| ledgerCategories | 帳本獨立物化副本 |

## API Contracts

`ledger-category-template`、`apply-template-on-create`；personal sync 域。

## Architecture & ADR Link

- `LedgerCategoryTemplatesPanel`；`LedgerBooksDrawer` 選用；`LedgerCategoriesPanel` 另存

Full decision record: [docs/adr/020-ledger-category-templates.md](../docs/adr/020-ledger-category-templates.md).
