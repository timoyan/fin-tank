# 010 資金列推算餘額與標籤

Living spec for AI context. ADR: [docs/adr/010-fix-funding-balances.md](../docs/adr/010-fix-funding-balances.md)

## Overview & Requirements

第一欄列／小計改用與頂部相同的流水推算餘額；銀行列加「帳號」「信用卡」標；移除「僅作支付選擇」；其他不加類型標。無 schema／sync 變更。

| ID | Requirement |
|----|-------------|
| FR-001 | 列／小計／零餘額計數＝推算餘額 |
| FR-002 | 銀行子項文字標籤 |
| FR-003 | 不擴大設定→帳戶 CRUD 餘額顯示 |

## Data Model

無新實體。覆寫顯示用 `balance`（投影結果，非靜態欄）。

## API Contracts

`funding-row-display`（UI／投影契約）。

## Architecture & ADR Link

- 合併純函式 `shared/model/finance`；`TankSummary`／`TankSummaryBankSection`

Full decision record: [docs/adr/010-fix-funding-balances.md](../docs/adr/010-fix-funding-balances.md).
