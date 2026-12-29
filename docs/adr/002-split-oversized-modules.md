# ADR 002: 過大模組拆分與結構對齊

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

生產路徑存在多個過大熱點（`financeActions`、`sync.ts`、多個 UI drawer／panel），審閱與變更成本高。需關注點拆分，但不可改產品語意、不可新增第二個 finance store、不可破壞公開入口。

## Decision

1. **熱點清冊** — 「前 10 大 ∪ 已點名前列」必拆；無硬行數門檻；觀察項（巨型測試檔）不強制。
2. **分切片合併** — 每片行為等價＋測試綠；feature 須前列全完成才驗收。
3. **公開入口相容** — `index.ts`／`store.ts`／原檔名預設再匯出。
4. **結構** — 單一 `shared/model/finance`；UI 在既有 FSD slice 內拆；伺服端抽 `functions/lib/*`；不新增平行架構樹。

## Consequences

- **Positive**: 審閱單位變小；FSD／單一 store／LWW 不變。
- **Negative**: 切片多、合併次數多；公開再匯出需防循環依賴回歸。
