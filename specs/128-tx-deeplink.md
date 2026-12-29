# 128 個人流水 `?tx=` 深連結

Living spec for AI context. ADR: [docs/adr/128-tx-deeplink.md](../docs/adr/128-tx-deeplink.md)

## Overview & Requirements

`?tx=<transaction_id>` 於 `/personal` 開啟記帳抽屜（編輯模式）。總覽本月流水可點入；其他 path 帶 `?tx=` 會 `replace` 導正至 `/personal`。僅現金類 `kind === cash` 流水。

| ID | Requirement |
|----|-------------|
| FR-001 | `?tx=` 僅綁定 `/personal`；他頁經導正處理 |
| FR-002 | 開啟編輯 `push`；關閉／儲存／刪除 `replace` 清除 `tx` |
| FR-003 | 總覽本月流水摘要連結至 `/personal?tx=` |
| FR-004 | `mapTxEditDeepLink` 在 viewport 映射前導正非 personal 路徑 |
| FR-005 | 深連結僅 cash；無效／已刪／非 cash 清參數不開抽屜 |

**Success**: SC-001–SC-003（深連結、總覽一致、導正 replace）— 單元測試＋實作。

**Edge**: 遠端列表載入中等待；`?tx=` 與 `?loan=` 並存時 tx 優先。

**Out of scope**: 共享帳本流水、`?tx=` 長期留在非 personal path。

## Data Model

無持久化變更。UI query `tx` 與 `loan`、`tab` 互斥（canonicalize）。

## API Contracts

無 HTTP 變更。契約層：

- `usePersonalTxEdit` — nuqs `tx`／`loan`／`tab`
- `usePersonalTxDeepLink` — drawer ↔ URL
- `mapTxEditDeepLink` / `sanitizeSearchForPath` / `canonicalizeSearchForPath` — [urlPageUi.ts](../apps/web/src/shared/lib/urlPageUi.ts)
- 矩陣延伸 ADR [005](../docs/adr/005-fix-share-deeplink.md)

## Architecture & ADR Link

| 區域 | 模組 |
|------|------|
| URL | `shared/lib/uiQuery.ts`, `shared/lib/urlPageUi.ts` |
| 殼層 sync | `app/useUrlPageUiSync.ts` |
| 流水 UI | `widgets/transaction-list`（`usePersonalTxDeepLink`, `TransactionListPanel`, `findEditableCashTx`） |
| 總覽入口 | `widgets/dashboard-workspace/ui/DashboardWorkspace.tsx` |
| 樣式 | `index.css` `.ft-overview-tx-link` |

Full decision record: [docs/adr/128-tx-deeplink.md](../docs/adr/128-tx-deeplink.md).