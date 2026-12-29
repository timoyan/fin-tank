# ADR 020: 共享帳本科目範本

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

新建共享帳本只能用系統預設科目種子；使用者需可 CRUD 個人範本、建立時套用、並將現有帳本科目另存為範本。範本屬個人資料，套用後帳本科目獨立。

## Decision

1. **資料** — D1 新表＋personal sync；範本＝顯示名稱＋有序科目名稱清單；驗證純函式。
2. **套用** — 新建可選範本；未選／系統預設 → 現行 `seedDefaultLedgerCategories`；範本失效則擋建立；物化為獨立 `ledgerCategories`（新 id）。
3. **另存** — 僅帳本擁有者；**僅** `LedgerCategoriesPanel` 提供；顯示序＝names 順序。
4. **UI** — `LedgerCategoryTemplatesPanel` CRUD；`LedgerBooksDrawer` 建立流選用。

## Consequences

- **Positive**: 重複科目結構可重用；帳本間科目仍獨立。
- **Negative**: 新表／sync 域；失效範本擋建立需 UX 清楚。
