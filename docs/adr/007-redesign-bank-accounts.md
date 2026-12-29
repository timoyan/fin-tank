# ADR 007: 銀行中心資金位置（banks＋funding_locations）

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

個人資金以「水箱類型」為主路徑，無法表達銀行下多帳號／信用卡與「其他」現金／自訂支付項。需新模型遷移且保留 id，並 rename 外鍵語意。

## Decision

1. **模型** — 新表 `banks`＋單一 `funding_locations`（`kind`）；銀行無 currency（幣別在帳號／卡上）；其他含身上現金與可支付自訂項。
2. **遷移** — 舊 `tanks` 遷移且保留 id；外鍵 rename：`source_funding_id`／`dest_funding_id`／`debit_funding_id`。
3. **產品** — 管理 IA＝銀行｜其他；信用卡 MVP 只當支付選擇；調撥同幣且兩端非卡。
4. **Store** — 新集合為真相；退場「水箱類型」作為建立主路徑。

## Consequences

- **Positive**: 銀行中心 IA；遷移保 id 降低 sync 斷裂。
- **Negative**: 遷移期仍併存舊表（由 008 卸除）；信用卡未付／帳單另案。
