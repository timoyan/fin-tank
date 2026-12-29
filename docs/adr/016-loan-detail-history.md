# ADR 016: 貸款詳情時間軸與 URL 驅動 dialog

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

貸款詳情缺歷史脈絡；dialog 開關未進 URL，無法深連／上一頁關閉。需唯讀時間軸，且不改 schema／sync／引擎計算。

## Decision

1. **時間軸** — 單一列表：關聯 `loantx-{loanId}-*` 流水＋利率沿革（至少初始利率）；投影新檔 `loanDetail.ts`（與寫入路徑分離）。
2. **URL** — `/personal?tab=loans&loan={id}`；開 push／關 replace；有 `loan` 時 canonicalize 補 `tab=loans`；無效 id 清參數。
3. **連動** — 深連同時選中列＋管理區；金額遮罩沿用既有。
4. **範圍** — UI 留 `features/manage-loans`；延伸 005 URL 矩陣於 `shared/lib`。

## Consequences

- **Positive**: 可深連貸款詳情；歷史可掃讀。
- **Negative**: 流水識別靠 id 前綴慣例；不回放引擎。
