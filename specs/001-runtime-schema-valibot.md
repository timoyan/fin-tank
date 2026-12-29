# 001 執行期 Schema 驗證（Valibot）

Living spec for AI context. ADR: [docs/adr/001-runtime-schema-valibot.md](../docs/adr/001-runtime-schema-valibot.md)

## Overview & Requirements

在 auth register／login、ledger money splits、sync change row 三個信任邊界導入 Valibot：後端強制閘門；SPA 送出前同等結構檢查。失敗閉合；畸形 sync 列略過。不重寫領域業務規則。

| ID | Requirement |
|----|-------------|
| FR-001 | Auth body 結構非法 → 400、無副作用 |
| FR-002 | Splits 寫入結構非法 → 失敗閉合 |
| FR-003 | Sync 列缺關鍵信封欄 → 略過該列、其餘繼續 |
| FR-004 | `#fn` schemas 權威；SPA `shared/validation` 鏡像 |
| FR-005 | 未知鍵允許；錯誤為穩定短句 |

**Success**: 前後端同等規則可測；快樂路徑回歸綠。

## Data Model

無 D1 變更。邏輯形狀：`AuthRegisterBody`／`AuthLoginBody`；`MoneySplit[]`；`SyncChangeRowBase`（`id`、`updated_at`、選用 `is_deleted`）。

## API Contracts

- Auth：parse JSON 後 `safeParse` → 既有 `jsonError` 400。
- Ledger：結構 schema 後再跑業務 `validateLedgerSplits`。
- Sync：`filterValidChangeRows`（或同等）後寫入；略過可測。

## Architecture & ADR Link

- `functions/lib/schemas/*`＋`src/shared/validation/schemas/*`
- Call sites：auth API、ledger splits、sync push／可選 pull

Full decision record: [docs/adr/001-runtime-schema-valibot.md](../docs/adr/001-runtime-schema-valibot.md).
