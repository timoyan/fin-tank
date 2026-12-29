# 009 個人第一欄銀行｜其他 UI

Living spec for AI context. ADR: [docs/adr/009-personal-column-ui.md](../docs/adr/009-personal-column-ui.md)

## Overview & Requirements

`TankSummary` 以銀行｜其他分塊；空銀行顯示「尚無帳號」；無其他則隱藏；孤兒帳號／卡不投影；信用卡不秀未付主金額。貸款／投資點列開詳情 dialog（貸款另帶管理面板）。

| ID | Requirement |
|----|-------------|
| FR-001 | 銀行｜其他分組投影 |
| FR-002 | 空銀行／空其他規則如上 |
| FR-003 | 其他新增無類型選單 |
| FR-004 | 貸款／投資點列行為如上 |

## Data Model

無新表。投影輸入：`banks`＋`funding_locations`＋貸款／投資列表。

## API Contracts

`personal-column-sections`、`detail-dialog`（UI 契約）。

## Architecture & ADR Link

- 分組函式 `shared/model/finance`；UI `entities/tank`；dialog 在 manage-loans／portfolio-actions

Full decision record: [docs/adr/009-personal-column-ui.md](../docs/adr/009-personal-column-ui.md).
