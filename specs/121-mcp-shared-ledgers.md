# 121 助手可使用共享帳本

Living spec for AI context. ADR: [docs/adr/121-mcp-shared-ledgers.md](../docs/adr/121-mcp-shared-ledgers.md)

## Overview & Requirements

已同意的助手可以讀取這位成員參與的共享帳本，並在與產品相同的資格下新增一筆支出或收入。讀取與新增各要另勾，不擴大 `finance:read` 與 `finance:transactions:create`。結算只回答誰墊多少，不寫進個人水箱。

| ID | Requirement |
|----|-------------|
| FR-001 | 同意頁可另勾「讀取我參與的共享帳本」；未勾時助手仍只有個人財務能力 |
| FR-002 | 可另勾「在我有權限的共享帳本新增一筆」；獨立於個人記帳，兩項預設不勾 |
| FR-003 | 讀取同意下列出未刪除、且這位成員所屬的帳本：名稱、期間、開閉、共編是否暫停、角色 |
| FR-004 | 單一帳本的未刪除科目、成員（顯示名與角色）、未刪除的具名分攤對象 |
| FR-005 | 該帳本流水可依日期區間與分頁讀取；已刪除不出現；帶出實付／撥入與分攤 |
| FR-006 | 每人實付、分攤與淨額與產品結算相同，且不寫個人交易或水箱 |
| FR-007 | 非成員、找不到、已刪除共用一個不存在的結果，不透露帳本是否存在 |
| FR-008 | 新增一筆支出或收入：日期、科目、台幣、可選外幣、支出手續費、說明、實付／撥入、支出分攤 |
| FR-009 | 開啟中的擁有者與可編輯者可寫；暫停時只有擁有者；已關閉、已結清、僅查看者零寫入 |
| FR-010 | 實付至少一人且合計等於成本；支出分攤有填則合計等於成本，只有一位實付人且未填分攤時由該人全擔；收入不得有分攤；對象須為成員或未刪除的分攤對象 |
| FR-011 | 可選一次性識別：同授權、同識別、同內容回傳既有那筆；內容不同則拒絕且不覆寫 |
| FR-012 | 不提供改刪流水、帳本生命週期、邀請、成員管理、科目管理、收據、語音，也不把結算寫進個人總帳 |
| FR-013 | 不把共享投資簿、個人投資或貸款混進這次能力 |
| FR-014 | 未授權、過期、已撤銷或缺少對應同意時拒絕，且回應不含業務內容 |
| FR-015 | 列表有預設筆數與接續方式 |
| FR-016 | 金額、幣別與四捨五入與產品記帳相同 |
| FR-017 | 成功新增的列在成員同步後，與助手收到的金額、科目、日期、實付與分攤一致 |

**Success**: 另勾讀取後能說出帳本名稱與最近流水（SC-001）。淨額與產品一致且個人水箱、個人流水筆數不變（SC-002）。科目與人名選對時，代記一次成功（SC-003）。未同意、已撤銷、非成員、僅查看、已關閉、暫停中的非擁有者全部拒絕且不留半筆（SC-004）。同步後產品欄位一致且沒有對應的個人交易（SC-005）。新增的寫入只有記一筆（SC-006）。

**Edge**: 沒有共享帳本時清單是空的。沒有分攤的舊支出仍可讀，但不進結算。外幣折不出台幣、未來日期、金額不是正數、分攤出現負數，整筆拒絕。支出成本是台幣金額加手續費。個人快照、水箱與個人月統計仍不含共享帳本。

**Out of scope**: 改或刪既有流水；建立、關閉或刪除帳本；邀請與成員管理；科目管理；收據與語音；結算進個人水箱；共享投資簿。

## Data Model

無新表、無新欄位。

- **帳本**（`ledgers`）：回傳 `id`、`name`、`start_date`、`end_date`、`note`、`status`（`settled` 視為 `closed`）、`sharing_paused`、呼叫者角色。已刪除，或呼叫者既不是成員也不是 `ledgers.user_id`，則不出現。沒有成員列的舊擁有者角色是 `owner`，查找不插入。
- **成員與分攤對象**：成員用 `ledger_members.user_id`，附角色與暱稱。分攤對象用未刪除的 `ledger_participants.id` 與顯示名。分攤裡的 `user_id` 必須是其中之一，或帳本擁有者。
- **科目**：這一本未刪除的 `ledger_categories`，不是個人科目。
- **流水**（`ledger_expenses`）：`user_id` 是帳本擁有者，`created_by` 是呼叫者。`source = manual`。收據、語音、`settled_tx_id` 為空。收入 `fee_twd = 0` 且沒有分攤。支出成本為 `amount_twd + fee_twd`。日期不得晚於台北今天。列表略過 `is_deleted = 1`。
- **結算**：不落庫。略過已刪、收入、以及其他帳本、以及沒有分攤的支出。`net = paid − share`，依淨額由大到小。另計納入筆數與略過的舊列數。
- **冪等**：`oauth_idempotency_keys` 的主鍵仍是 `(user_id, grant_id, idempotency_key)`。雜湊不含識別本身。支出 id 存在既有的 `transaction_id`。同識別不同內容不寫入。
- **同意**：`finance:ledgers:read`、`finance:ledger-expenses:create`。舊授權不會自動得到這兩個字。

## API Contracts

沒有新的 HTTP 路由。入口仍是 `POST /api/mcp`，Bearer 與既有撤銷規則不變。範圍不足是既有的 scope 錯誤，不含帳本內容。

| Tool | Scope | 要點 |
|------|-------|------|
| `list_shared_ledgers` | `finance:ledgers:read` | 無輸入。帳本陣列 |
| `list_ledger_categories` | 同上 | `ledger_id`。未刪除科目 `id`、`name` |
| `list_ledger_parties` | 同上 | `members` 與 `participants` |
| `list_ledger_expenses` | 同上 | `from`／`to`、`limit` 預設 50、最大 100、`cursor`。`date DESC, id DESC`。無收據與語音 |
| `get_ledger_settlement` | 同上 | `rows` 為 `user_id`、`paid`、`share`、`net`，外加筆數。不寫入 |
| `create_ledger_expense` | `finance:ledger-expenses:create` | 一筆支出或收入。可選 `idempotency_key` |

新增時，未帶實付且呼叫者是這本帳的人，則由呼叫者付全額。支出只有一位實付人且未帶分攤時，複製該人為全部分攤。收據、語音、`settled_tx_id`、個人持倉與個人水箱欄位不接受。

## Architecture & ADR Link

- 範圍：`apps/web/functions/lib/oauth/scopes.ts` 與 `apps/web/src/shared/oauth/scopes.ts`。Well-known 經 `scopesSupported()` 帶出。
- 同意頁：`AuthorizeConsentPage`。兩格沿用既有勾選樣式，預設不勾。
- HTTP：`requiredScopeForTool` 把五個讀工具對到 `finance:ledgers:read`，把 `create_ledger_expense` 對到 `finance:ledger-expenses:create`。工具內仍有一層不足範圍的拒絕。
- 讀取：`resolveLedgerAccess`、`ledgerReads.ts`。結算在 `ledgerSettlement.ts`，不引用 `apps/web/src`。
- 寫入：`createLedgerExpense.ts`。資格用 `canWriteSharedContainer`，分攤用 `#fn/ledgerSplits`。`apps/web/functions/api/mcp.ts` 把 `USER_PRESENCE` 傳進 `notifyLedgerDirty`。
- 個人快照、水箱與個人月統計的查詢不變。

Full decision record: [docs/adr/121-mcp-shared-ledgers.md](../docs/adr/121-mcp-shared-ledgers.md).
