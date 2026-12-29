# ADR 001: 執行期 Schema 驗證（Valibot）

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

Auth body、ledger splits、sync change row 三個信任邊界僅靠手寫 `typeof`／寬鬆 parse，前後端規則易漂移；畸形 sync 列若整批失敗會拖累合法列。需結構閘門，但不重寫 Zustand／領域業務規則。

## Decision

1. **Valibot** — 生產依賴；結構驗證（非密碼政策／分攤加總／LWW）。
2. **鏡像** — `#fn` `functions/lib/schemas/*` 為後端權威；SPA `src/shared/validation/schemas/*` 鏡像（不可 `#fn` import）；fixture／契約測鎖同等規則。
3. **Auth／splits** — register／login 解析後先 `safeParse`，失敗 400、無副作用；寫入 splits 嚴格失敗閉合；hydrate 可維持寬鬆。
4. **Sync 信封** — 共通信封 `id`＋`updated_at`（選用 `is_deleted`）；不合格列略過、同批其餘繼續；未知鍵允許。
5. **可觀測性** — v1 以純函式／單測證明略過；不強制 UI 提示。

## Consequences

- **Positive**: 邊界失敗閉合；前後端結構規則可測一致；畸形 sync 列不拖垮整批。
- **Negative**: 雙份 schema 需契約測維持；全實體逐欄 schema 另案。
