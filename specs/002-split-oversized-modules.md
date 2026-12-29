# 002 過大模組拆分與結構對齊

Living spec for AI context. ADR: [docs/adr/002-split-oversized-modules.md](../docs/adr/002-split-oversized-modules.md)

## Overview & Requirements

對生產熱點做關注點拆分（職責分離＋薄編排）；分切片合併、行為等價；公開入口預設再匯出。不改產品語意／LWW／單一 finance store。

| ID | Requirement |
|----|-------------|
| FR-001 | 前列熱點（前 10 ∪ 點名）必拆完才驗收 |
| FR-002 | 每切片行為等價＋相關測綠 |
| FR-003 | 公開 `index`／`store`／原檔名預設相容 |
| FR-004 | 不新增第二 finance store；SPA 不 import `#fn` |

## Data Model

無產品實體變更。文件實體：熱點清冊列、切片交付紀錄。

## API Contracts

無新對外 HTTP。內部：`hotspot-inventory`、`public-entry-compat`、`slice-delivery`（見原 contracts 語意）。

## Architecture & ADR Link

- `financeActions/*`、`shared/sync`、`functions/lib/syncPush`、各 UI drawer／panel 內拆

Full decision record: [docs/adr/002-split-oversized-modules.md](../docs/adr/002-split-oversized-modules.md).
