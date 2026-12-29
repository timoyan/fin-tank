# 008 卸除舊 tanks

Living spec for AI context. ADR: [docs/adr/008-drop-legacy-tanks.md](../docs/adr/008-drop-legacy-tanks.md)

## Overview & Requirements

產品與 sync 只認 `banks`＋`funding_locations`；移除客戶端 tanks 鏡像／遷移 UI；閘門通過後 DROP tanks。上線：先產品 → 再 DROP。

| ID | Requirement |
|----|-------------|
| FR-001 | 客戶端無 tanks 集合／遷移 UI |
| FR-002 | 無未對應活躍舊水箱閘門 |
| FR-003 | Sync 不再交換 tanks |
| FR-004 | DROP 為營運 SQL，非應用一鍵 |

## Data Model

DROP `tanks`（遠端／本地）。閘門輸入：舊水箱活躍狀態 vs funding 對應。

## API Contracts

`drop-tanks-gate`、`rollout-order`。

## Architecture & ADR Link

- 閘門純邏輯 `shared/model/finance`；摘要改寫；退役遷移 seed／e2e

Full decision record: [docs/adr/008-drop-legacy-tanks.md](../docs/adr/008-drop-legacy-tanks.md).
