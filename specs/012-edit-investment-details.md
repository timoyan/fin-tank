# 012 持倉明細編輯與重放

Living spec for AI context. ADR: [docs/adr/012-edit-investment-details.md](../docs/adr/012-edit-investment-details.md)

## Overview & Requirements

持倉詳情列出相關 `Transaction`；買／賣可編日期／數量／金額／扣款水箱（賣出可改已實現損益科目）。儲存時重放全部買／賣；賣超則整筆不寫入。已入帳買入可整筆取消（退回扣款、重算後續已實現損益），見 [specs/120-cancel-position-buy.md](120-cancel-position-buy.md)。賣出仍不可用該動作取消。

| ID | Requirement |
|----|-------------|
| FR-001 | 明細列表依日期；買／賣可編、其餘唯讀 |
| FR-002 | Replay：日期升序、同日 id 升序 |
| FR-003 | 賣出當下重算已實現損益 |
| FR-004 | 賣超 → 錯誤、零寫入 |

## Data Model

無新表。編輯目標為既有持倉相關 `Transaction`；成本／數量由重放得出。

## API Contracts

`position-detail-edit`（UI＋action 錯誤形狀）。

## Architecture & ADR Link

- `PositionDetailDialog`；store replay action；排序／賣超可測

Full decision record: [docs/adr/012-edit-investment-details.md](../docs/adr/012-edit-investment-details.md).
