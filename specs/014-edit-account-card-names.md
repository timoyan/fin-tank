# 014 帳戶／信用卡名稱編輯

Living spec for AI context. ADR: [docs/adr/014-edit-account-card-names.md](../docs/adr/014-edit-account-card-names.md)

## Overview & Requirements

設定→帳戶銀行區塊：帳號改顯示名；信用卡改顯示名＋末四碼。UX 對齊「其他」編輯模式。沿用 `saveFundingLocation`；不改 schema／sync。

| ID | Requirement |
|----|-------------|
| FR-001 | 帳號可改 name |
| FR-002 | 信用卡可改 name＋last4（UI 驗證） |
| FR-003 | 保留 id／bank_id／kind／currency／balance |
| FR-004 | 顯示面連動摘要 |

## Data Model

既有 `FundingLocation`；無新欄位必改（末四碼若已存在則寫入）。

## API Contracts

`banks-panel-edit`（UI 契約）。

## Architecture & ADR Link

- `BanksPanel` 補編輯入口；不新增 feature slice

Full decision record: [docs/adr/014-edit-account-card-names.md](../docs/adr/014-edit-account-card-names.md).
