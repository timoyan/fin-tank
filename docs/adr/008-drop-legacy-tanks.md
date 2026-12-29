# ADR 008: 卸除舊 tanks 表與客戶端鏡像

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

007 遷移後產品與 sync 應只認 `banks`＋`funding_locations`；客戶端仍留 `tanks` 鏡像／遷移 UI 會延長雙模型窗口。需閘門後 DROP，順序正確以免資料遺失。

## Decision

1. **產品只認新模型** — 移除客戶端 `tanks` 集合／鏡像與遷移 UI；摘要／投影改寫。
2. **閘門** — 無未對應活躍舊水箱才允許 DROP；閘門純邏輯在 `shared/model/finance`。
3. **上線順序** — 先發佈產品 → 再 DROP 遠端／本地 `tanks`（SQL＋quickstart，非應用內一鍵 DROP）。
4. **測試** — 退役遷移 seed／遷移 e2e；改測新模型與閘門；sync 契約不再交換 tanks。

## Consequences

- **Positive**: 單一資金模型；遷移期結束。
- **Negative**: DROP 為營運步驟，需閘門證據；舊備份還原路徑變窄。
