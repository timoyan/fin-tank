# 016 貸款詳情時間軸與 URL dialog

Living spec for AI context. ADR: [docs/adr/016-loan-detail-history.md](../docs/adr/016-loan-detail-history.md)

## Overview & Requirements

貸款詳情下方單一時間軸（`loantx-{loanId}-*`＋利率沿革）。Dialog 由 `/personal?tab=loans&loan={id}` 驅動（開 push／關 replace）；無效 id 清參數；深連選中列＋管理區。

| ID | Requirement |
|----|-------------|
| FR-001 | 唯讀時間軸；至少含初始利率 |
| FR-002 | URL 開關 dialog；canonicalize 補 `tab=loans` |
| FR-003 | 深連連動選中／管理區 |
| FR-004 | 無 schema／sync／引擎計算變更 |

## Data Model

時間軸列：流水事件＋利率沿革列；投影於 `loanDetail.ts`。

## API Contracts

`loan-detail-url`（URL 鍵延伸 005 矩陣）。

## Architecture & ADR Link

- `features/manage-loans`；URL 規則 `shared/lib`

Full decision record: [docs/adr/016-loan-detail-history.md](../docs/adr/016-loan-detail-history.md).
