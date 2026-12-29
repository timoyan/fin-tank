# 018 分類科目遷移與列操作語言

Living spec for AI context. ADR: [docs/adr/018-categories-migrate-ui.md](../docs/adr/018-categories-migrate-ui.md)

## Overview & Requirements

分類／科目桌機左右分欄；單筆遷移只改 `group_id`（拒同名／系統／無目標）；「編輯／⋯」視覺與帳戶／群組列統一（`RowOverflowMenu`）。

| ID | Requirement |
|----|-------------|
| FR-001 | 左右分欄管理群組／科目 |
| FR-002 | 遷移只改 group_id；驗證純函式 |
| FR-015 | 編輯＝次要文字鈕；⋯＝ghost／menu；跨帳戶／分類／群組共用 |

## Data Model

既有 category／group；遷移不改關聯 tx 的 category id。

## API Contracts

`categories-settings-layout`、`category-migrate`、`settings-row-actions`。

## Architecture & ADR Link

- 分類 UI＋`shared` `RowOverflowMenu`／共用列 action CSS

Full decision record: [docs/adr/018-categories-migrate-ui.md](../docs/adr/018-categories-migrate-ui.md).
