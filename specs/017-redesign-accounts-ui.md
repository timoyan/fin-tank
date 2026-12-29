# 017 帳戶設定左右分欄 UI

Living spec for AI context. ADR: [docs/adr/017-redesign-accounts-ui.md](../docs/adr/017-redesign-accounts-ui.md)

## Overview & Requirements

桌機加寬設定 drawer；帳戶分頁左表單／右銀行｜其他列表；列常駐「編輯」＋「⋯」收納停用／刪除。不改資金模型／store／sync。

| ID | Requirement |
|----|-------------|
| FR-001 | `.settings-drawer-panel` 桌機加寬（全分頁） |
| FR-002 | 帳戶左右分欄；窄螢幕單欄 |
| FR-003 | 列「編輯」＋「⋯」危險操作 |

## Data Model

無變更。

## API Contracts

`accounts-settings-layout`（UI／CSS 契約）。

## Architecture & ADR Link

- `manage-funding`：`FundingManager` 組 Banks／Other 表單區＋列表區

Full decision record: [docs/adr/017-redesign-accounts-ui.md](../docs/adr/017-redesign-accounts-ui.md).
