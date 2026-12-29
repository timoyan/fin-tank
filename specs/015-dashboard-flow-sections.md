# 015 總覽交易／投資流水與共享投資捷徑

Living spec for AI context. ADR: [docs/adr/015-dashboard-flow-sections.md](../docs/adr/015-dashboard-flow-sections.md)

## Overview & Requirements

`/dashboard` 拆近期交易流水與近期投資流水；新增進行中共享投資捷徑（簿名＋本人持有 TWD、深連結）。無 schema／API／sync 變更。

| ID | Requirement |
|----|-------------|
| FR-001 | 日常 vs 個人投資依 `Transaction.kind` 分區 |
| FR-002 | 共享投資列：本人持有 TWD＋深連結 |
| FR-003 | 桌機左右欄／窄螢幕單欄同序；內容寬 ~1280 |

## Data Model

無新實體。投影：最近交易、最近投資事件、進行中共享投資簿。

## API Contracts

`dashboard-sections`（UI／投影契約）。

## Architecture & ADR Link

- `pages/dashboard`；分類／列表純邏輯 `shared/model/finance`

Full decision record: [docs/adr/015-dashboard-flow-sections.md](../docs/adr/015-dashboard-flow-sections.md).
