# 權限政策層重新設計（審查稿）

**狀態：** 草稿，待 review。尚未進入 Spec Kit，也尚未改程式。  
**日期：** 2026-12-24  
**範圍決策：** 統一 SPA／問帳／MCP 的能力檢查；不改人類角色；不做管理後台。  
**Agent 決策：** 維持「使用者委託」，不做成可被邀請進帳本的獨立 principal。  
**Authentication：** 若先做完整登入重寫，見 [`specs/authn-rewrite.md`](authn-rewrite.md)。本檔仍只處理授權收斂。

這份文件給人審閱用。通過後，第一刀才走 Spec Kit（建議主題 `authz-policy-kernel`）。正式規格會寫進 `specs/<nnn>-authz-policy-kernel/`，本檔不取代 living spec。

---

## 1. 為什麼要重做授權層

fin-tank 已經能登入、共享帳本／投資簿，也能讓外部 AI 代理經 MCP 讀寫一部分資料。問題不在「沒有權限」，而在**三套檢查各寫各的**：

| 入口 | 現況怎麼擋 | 缺口 |
|------|------------|------|
| SPA／sync／CSV | [`requireUser`](../apps/web/functions/lib/auth.ts) 後綁 `user_id` 或 membership | 個人 API 幾乎都是「有登入就能做本人全部的事」 |
| 問帳 `POST /api/chat` | 只 `requireUser` | 登入即可呼叫全部唯讀工具；讀得到持倉、貸款、退休。MCP 多數還沒開這些讀取 |
| MCP `POST /api/mcp` | OAuth Bearer + 5 個帳號級 scope | 工具閘在 [`requiredScopeForTool`](../apps/web/functions/lib/mcp/server.ts)；共享寫入才重用 `canWriteSharedContainer` |

之後每加一個 MCP 工具或問帳讀取，都要再抄一次 scope、membership、關閉、暫停規則。Agent 能力會繼續長，這層會愈來愈難對齊。

可重寫的是**授權層**，不是登入方式，也不是共享角色。

---

## 2. 建議結論

1. **Agent = 使用者委託。** 不把 Agent 做成獨立帳號，也不邀請 Agent 進共享帳本。實付／分攤綁在真人 `user_id`；獨立 agent 成員會把「誰付錢、誰負擔」弄混。
2. **新增單一政策核心。** 所有入口都問同一個 `can(principal, capability, resource)`。
3. **人類角色維持現況。** 個人資料：`session + user_id`。共享容器：`owner / editor / viewer`（[`writeAccess.ts`](../apps/web/functions/lib/sharing/writeAccess.ts)）。
4. **MCP 憑證維持 OAuth Bearer。** Session cookie 不能打 MCP（既有規格 048）。
5. **資源級 grant、寫入草稿核准、稽核表：** 政策介面先留欄位，第一刀不改產品行為。
6. **明確不做：** 管理後台、家庭／共用日常總帳、改 owner／editor／viewer、把 Agent 邀進帳本、L3 結算進個人水箱。

---

## 3. 現況盤點

### 3.1 登入與個人資料

- Email＋密碼或 Passkey；HttpOnly session cookie `fin_tank_session`。
- `requireUser` 接受 cookie，或 `Authorization: Bearer` 的 **session token**（不是 OAuth）。
- `AuthUser` 只有 `{ id, email, nickname }`。沒有 `users.role`、`is_admin`、permission 表。
- 業務表複合鍵 `(user_id, id)`。個人 API 授權幾乎等於「登入且是本人」。
- 註冊受 `REGISTER_MODE`（`open`／`invite`／`closed`）。`invite` 時，任一已登入使用者都能建註冊邀請。

### 3.2 共享容器

帳本與投資簿共用寫入矩陣，D1 表與 HTTP 路徑仍分開。

| 身分 | 登入 | 能力摘要 |
|------|------|----------|
| owner | 是 | 管邀請、改角色、移除成員、關閉／暫停、寫內容 |
| editor | 是 | 開啟且未暫停時可寫內容；不能管邀請／成員 |
| viewer | 是 | 可讀；內容寫入拒絕或 sync skip |
| participant | 否 | 只有顯示名，可出現在分攤；無 session |

核心函式：`canWriteSharedContainer`、`canManageInvites`。關閉後誰都不能寫內容；暫停時只有 owner 可寫。邀請預設角色是 editor，可指定 viewer。

### 3.3 MCP／OAuth

現行 5 個 scope（[`oauth/scopes.ts`](../apps/web/functions/lib/oauth/scopes.ts)）：

| Scope | 能力 |
|-------|------|
| `finance:read` | 個人總覽、水箱、科目、流水、月／年報、支出日曆 |
| `finance:transactions:create` | 建立與更新個人現金流水 |
| `finance:categories:create` | 建立個人科目與群組 |
| `finance:ledgers:read` | 讀自己參與的共享帳本 |
| `finance:ledger-expenses:create` | 在有寫入資格的帳本新增一筆 |

補充：

- 同一 user＋client 只有一筆有效 grant；再次同意會整組取代 scopes。
- Access token 約 1 小時，refresh 約 30 天；撤銷立即失效。
- Scope 是帳號級：勾了 `finance:ledgers:read` 就能讀**所有**自己參與的帳本。
- 同意頁：`finance:read` 預設開啟；其餘預設不勾。
- CIMD 未做（048 延後）。Client 走 DCR。
- 無 MCP 操作稽核表；048 寫明 v1 不對建立交易設小時配額。

MCP 寫入共享帳本時已呼叫 `canWriteSharedContainer`。讀取用 membership，非成員與不存在共用「找不到」。

### 3.4 問帳與 MCP 的能力落差

問帳是站內、session、唯讀。它已能讀持倉、配息、貸款、退休、淨資產歷史；MCP 目前沒有對等工具。ADR 135 也寫明部分問帳工具不登記進 MCP。

這次重設計**不**順便把這些能力開給 MCP。只要求問帳改走同一套 `personal.read`／`ledger.read`／`portfolio.read` 判斷。

---

## 4. 目標模型

```mermaid
flowchart TD
  sessionCookie[SessionCookie] --> principal[Principal]
  oauthBearer[OAuthBearer] --> principal
  principal --> policy["can capability plus resource"]
  policy --> userScope[user_id isolation]
  policy --> membership[sharing membership]
  spaApi[SPA APIs and sync] --> policy
  chatApi[Chat reads] --> policy
  mcpApi[MCP tools] --> policy
```

### 4.1 Principal

| 種類 | 意思 |
|------|------|
| `session` | 已登入使用者。能力 = 該使用者在產品裡本來就能做的事 |
| `oauth` | 同一 `user_id`，外加 `grantId`、已授 scopes、可選 `resourceConstraints` |
| `cron` | 既有 `CRON_SECRET` 內部排程，不走使用者能力 |

第一刀 `resourceConstraints` 恒為空，等於不限資源。之後若 grant 帶 `ledgerIds`／`fundingIds`，再做交集。

Session 與 OAuth 不得混用：MCP 不接受 session cookie；一般 SPA API 不接受 MCP access token。

### 4.2 Capability 目錄

Capability 是內部穩定字串。OAuth scope 只是對外別名。第一刀對齊**現有行為**，不新增產品能力。

| Capability | 對應 scope／入口 | 第一刀 |
|------------|------------------|--------|
| `personal.read` | `finance:read`；問帳個人讀取 | 要做 |
| `personal.tx.write` | `finance:transactions:create` | 要做 |
| `personal.categories.write` | `finance:categories:create` | 要做 |
| `ledger.read` | `finance:ledgers:read`；問帳共享帳本讀取 | 要做 |
| `ledger.expense.write` | `finance:ledger-expenses:create` | 要做 |
| `portfolio.read` | 問帳已讀共享投資權益；MCP 仍不開工具 | 要做（只收斂問帳） |
| `account.session` | SPA 專用：設定、邀請註冊、OAuth 同意、CSV | 目錄先定；OAuth principal 永遠沒有這項 |

之後要開持倉／貸款／投資簿 MCP，只加 capability 與 scope 對照，不必再改三處閘道。

### 4.3 決策順序

1. **認證：** session 或 OAuth audience；混用直接拒絕。
2. **能力：** OAuth 必須持有對應 scope；session 對產品能力預設通過。
3. **資料邊界：** 個人列看 `user_id`；共享列看 membership。
4. **共享寫入：** 繼續呼叫既有 `canWriteSharedContainer`／`canManageInvites`，不重寫矩陣。
5. **資源限縮：** 若 grant 帶資源清單，再交集。第一刀略過。

拒絕語意維持現況：

- 未登入 → 401
- MCP 缺 scope → 403 + `WWW-Authenticate`
- 非成員與不存在 → 共用「找不到」
- viewer 寫入 → skip／拒絕，與今日相同

---

## 5. 第一刀：`authz-policy-kernel`

**目標：** 行為不變，只收斂檢查點。零 D1 schema 變更。

1. 新增 `#fn/authz`：`Principal`、`Capability`、`can()`、scope↔capability 對照。真正 enforcement 在後端。前端若需要，只鏡像常數。
2. MCP：`gateToolsCallScope` 與工具內檢查改走 `can()`。`tools/list` 可依已授 scope 隱藏未授權工具；未授權呼叫仍 403。
3. 問帳：`runChatRead` 改走同一 `personal.read`／`ledger.read`／`portfolio.read`。仍用 session，不改成 OAuth。
4. 共享 HTTP／MCP 讀寫：membership 與 `canWriteSharedContainer` 改由政策核心呼叫，不複製條件。
5. 個人 SPA API：**不**一次改完全部 handler。第一刀只改 MCP、chat、sharing 熱路徑；其餘 `requireUser + user_id` 列為後續機械遷移清單。
6. 既有 5 個 scope、同意頁預設、grant 整組取代、撤銷立即失效：全部保持。
7. 測試：政策純函式矩陣（session／oauth × capability × viewer／editor／owner × closed／paused）；既有 MCP scope 測試與 sharing writeAccess 測試改為鎖同一核心。

**本刀不做：** 新 MCP 工具、CIMD、資源級同意 UI、寫入待核准、audit 表、rate limit、註冊邀請改 admin、改 D1 人類角色。

建議落點：

- 後端：`apps/web/functions/lib/authz/`
- 既有閘道：`apps/web/functions/lib/mcp/server.ts`、`apps/web/functions/lib/chatReads/`、`apps/web/functions/lib/sharing/`
- 不把政策放進 Zustand finance store

---

## 6. 後續刀（架構預留，需另開 Spec Kit）

每一刀一次一個 Spec Kit，不開 mega-spec。見 [`docs/codebase-health.md`](../docs/codebase-health.md)。

| 後續刀 | 內容 |
|--------|------|
| Agent 最小權限 | 拆 `finance:read`（總覽／流水／報表）、獨立 `transactions:update`、grant 可限縮帳本 |
| Agent 安全營運 | MCP／DCR 限流、操作稽核、高風險寫入（刪除、邀請、匯出）人工確認 |
| 能力擴張 | 問帳已有、MCP 未開的持倉／配息／貸款／退休／淨資產歷史；共享投資簿仍獨立 scope |
| CIMD | 048 已延後的 client 識別 |
| 個人 API 遷移 | 其餘 `requireUser + user_id` handler 改走政策核心 |

第一刀的 `can()` 簽名要能接 `resource`，避免後續刀再拆一次介面。

---

## 7. 憲法對齊

| 原則 | 本設計 |
|------|--------|
| I 文件／CHANGELOG | 真正落地進 `main` 時再寫 CHANGELOG。本審查稿本身不是產品行為變更 |
| II FSD／`#fn/` | 政策放 `functions/lib/authz`，不進 finance store |
| III 領域邊界 | 不把共享結算寫進個人水箱；Agent 不變成帳本成員 |
| V D1 為真相 | 政策讀 D1 membership／grant |
| VII 重大變更才停審 | 第一刀零 schema 變更；本檔先給人 review |

不新增 `docs/plans/`。

---

## 8. 請 review 的問題

請直接在這份檔上改，或回覆要調整的點。下面幾項會決定第一刀規格怎麼寫：

1. 第一刀是否維持「行為不變、只收斂 MCP／問帳／sharing」？還是希望連個人 SPA API 一次遷完？
2. `tools/list` 依已授 scope 隱藏工具，是否接受？（未授權呼叫仍 403）
3. 問帳是否繼續用 session、只共用 capability 判斷？還是之後也要能被外部代理呼叫？
4. 資源級 grant（只授權某一本帳）要放第一刀，還是維持後續刀？
5. 本檔路徑 `specs/authz-policy-redesign.md` 是否可接受？審查通過後再 `/speckit-specify`。

---

## 9. 下一步

1. Review 本檔。
2. 依意見改稿。
3. 通過後對第一刀跑 Spec Kit：`specify → clarify → plan → tasks → analyze`。
4. Analyze 通過後才 implement。Orca 上 `project-implementer` 若仍 live，由 coordinator 派發，不在 coordinator 對話大改碼。

規劃與本審查稿：**local**（coordinator）。尚未派發 implementer／checker／reviewer。
