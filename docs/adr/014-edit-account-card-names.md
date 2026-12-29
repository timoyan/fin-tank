# ADR 014: 帳戶／信用卡顯示名稱編輯

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

設定→帳戶「其他」可編輯，銀行下帳號／信用卡缺編輯入口；需改顯示名稱（卡另改末四碼），且不改 schema／sync。

## Decision

1. **寫入** — 沿用 `saveFundingLocation`；保留 `id`／`bank_id`／`kind`／`currency`／`balance`。
2. **UX** — 對齊 `OtherFundingPanel`：列「編輯」→ 上方表單進編輯模式 → 儲存／取消重置。
3. **末四碼** — UI 驗證，不可只靠 normalize；顯示面連動既有摘要。
4. **範圍** — 僅 `BanksPanel` 補缺口；不新增 feature slice。

## Consequences

- **Positive**: 銀行子項可改名；寫入路徑單一。
- **Negative**: 不改 kind／幣別／銀行歸屬（刻意）。
