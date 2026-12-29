# AI 場景權限控制：對照開源方案的缺口（審查稿）

**狀態：** 草稿，待 review。尚未進入 Spec Kit，也尚未改程式。  
**日期：** 2026-12-24  
**對照稿：**

- 保守授權收斂：[`specs/authz-policy-redesign.md`](authz-policy-redesign.md)
- 整套 Authn／Authz 重寫：[`specs/authn-authz-rewrite.md`](authn-authz-rewrite.md)
- Authentication 完整重寫：[`specs/authn-rewrite.md`](authn-rewrite.md)

這份文件回答：若參考能滿足 AI／MCP 場景的開源權限方案，fin-tank 還缺什麼。本檔不取代前兩份路線稿，也不取代 living spec。

---

## 1. 結論先講

開源引擎能補的是「每次呼叫怎麼判定」。  
它們補不到 fin-tank 的帳務規則，也補不到 Agent 營運控制。

對照 OpenFGA、Cerbos、Cedar，以及 [MCP 授權規格 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) 之後：

1. MCP 傳輸層 fin-tank 已有不少：PKCE、PRM、audience、`insufficient_scope` step-up。
2. 缺的是呼叫當下的細粒度判定，以及 Agent 與使用者分開治理。
3. 即使導入 OpenFGA 或 Cerbos，共享關閉／暫停、實付分攤、L3 不進總帳，仍要留在產品 kernel。
4. 建議學開源模式，不必先上獨立 Zanzibar 服務。Cloudflare Pages Functions 比較適合內嵌小型 `authorize()`。

---

## 2. 開源方案實際覆蓋什麼

| 層 | 代表 | 能做的事 | 停在哪裡 |
|----|------|----------|----------|
| MCP／OAuth | [MCP Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) | 證明 token 有效、audience 正確、scope 不足可 step-up | 細粒度授權標成 optional。OAuth 只回答「這是不是發給我的有效 token」 |
| 政策判定 | Cerbos、Cedar、OPA | 每次 tool call 問 allow／deny，可看參數與 context | 不內建帳本分攤、水箱行為、金額口徑 |
| 關係授權 | OpenFGA、SpiceDB | 誰對哪個資源有什麼關係；可 `ListObjects` 過濾工具 | 要自己建模；財務不變條件仍在應用層 |
| 決策介面 | AuthZEN（2026-01 定稿） | PEP 問 PDP：subject + action + resource + context | 只是問答協定，不是產品規則 |

它們回答的是：這個主體，現在，能不能對這個資源做這個動作。  
它們不回答：這筆記帳合不合法、誰實付、誰分攤、金額是否超過門檻。

參考：

- [OpenFGA：MCP 工具授權](https://openfga.dev/docs/modeling/agents/mcp-authorization)
- [OpenFGA：Agent 作為 principal](https://openfga.dev/docs/modeling/agents/agents-as-principals)
- [OpenFGA：任務級授權](https://openfga.dev/docs/modeling/agents/task-based-authorization)
- [Cerbos：MCP 授權標準與仍缺什麼](https://www.cerbos.dev/blog/mcp-authorization-standards)
- [Cerbos：MCP 細粒度控制](https://www.cerbos.dev/blog/mcp-authorization)

---

## 3. 為什麼 OAuth scope 不夠

Cerbos 對 MCP 的整理，對 fin-tank 同樣成立：

1. **Scope 在發 token 時就固定。** 它看不到這次呼叫的 `ledger_id`、金額、日期。
2. **Scope 是類別，不是決策。** `finance:ledgers:read` 表示「可讀共享帳本」，不是「可讀這一本」。
3. **真正的問題發生在呼叫當下：** 這個 Agent，代表這位使用者，能不能用這些參數呼叫這個工具。

所以正確分層是：

- OAuth：認證 Agent，綁 audience，給粗 scope。
- 政策核心：每次 `tools/call` 再判定。
- 產品 kernel：判定通過後，仍要跑記帳與共享規則。

fin-tank 現況停在第一層加部分第二層。共享寫入有 `canWriteSharedContainer`，但授權層看不到參數。

---

## 4. 對照開源 AI 權限清單

下面用常見 Agent 權限條件，對上現況與兩份路線稿。

| 條件 | 現況 | 保守稿 | 整套重寫稿 | 仍缺 |
|------|------|--------|------------|------|
| Agent 與使用者分開識別 | grant 綁 user＋client | 仍是委託使用者 | 仍是委託使用者 | 稽核上看不出「人點的」還是「Agent 代操」 |
| 委託後權限只能縮小 | Agent ≈ 使用者 ∩ scope | 同左 | 同左 | 沒有 Agent 上限；勾了 scope 就接近本人能力 |
| 短效、可撤銷 token | 有，約 1h／30d，可撤銷 | 維持 | 維持 | 已有 |
| 每次 tool call 再檢查 | 有 scope 閘 + 部分 membership | 收到 `authorize()` | 同左 | 還沒看呼叫參數 |
| 資源級權限 | 帳號級 scope | 介面預留 | schema 預留 | 不能只授權某一本帳、某個水箱 |
| 呼叫參數檢查 | 業務驗證有，授權層沒有 | 未寫進政策 | 未寫進政策 | `create_ledger_expense` 的帳本、金額，授權當下看不到 |
| `tools/list` 依權限隱藏 | 固定列出全部工具 | 可選做 | 要做 | 現況未做 |
| 讀取當下過濾 | 個人靠 `user_id`，共享靠 membership | 同左 | 同左 | 問帳一次讀本人全部可見資料，沒有任務範圍 |
| 高風險人工核准 | 無 | 後補 | 可選草稿 | 刪除、邀請、大額寫入沒有核准佇列 |
| 稽核：誰、代表誰、做了什麼 | 無 | 後補 | 有表 | 現況完全沒有 |
| 任務級／限時授權 | 無 | 無 | 無 | OpenFGA 的 task／temporal grant 兩份稿都沒寫 |
| CIMD | 無，只有 DCR | 後補 | 有寫 | MCP 新規格 SHOULD 支援 CIMD；DCR 已降為相容用途 |

已有、應保留：

- OAuth 2.1 授權碼 + PKCE
- Protected Resource Metadata
- Resource audience 綁 `/api/mcp`
- Session cookie 不能打 MCP
- 撤銷 grant 立即失效
- 共享寫入重用 `canWriteSharedContainer`

---

## 5. 就算導入 OpenFGA 或 Cerbos，仍缺這些

這些是產品規則，政策引擎不會自動長出來。

### 5.1 領域不變條件

必須留在 `#fn/sharing` 與記帳驗證：

- 共享帳本關閉／暫停
- viewer 不可寫
- 實付合計等於成本
- 收入不得有分攤
- L3 結算不進個人水箱
- 信用卡水箱不走一般單卡餘額口徑

ReBAC tuple 可以表達「誰是這本帳的 editor」，表達不了「這筆分攤加總是否正確」。

### 5.2 參數級財務政策

例如：

- 單筆超過多少要人確認
- 只能記今天以前
- 只能動指定帳本
- 禁止 Agent 改共享科目或邀請成員

Cerbos／Cedar 能寫這種規則，但門檻與例外仍要產品定義。

### 5.3 雙主體判定

安全預設應是：

**使用者允許，且這次 grant／任務也允許。**

現況是 grant 幾乎等於使用者能力的子集，沒有獨立的 Agent 天花板。  
前兩份稿都維持「Agent = 使用者委託」，這可以成立；但仍應在稽核與授權結果裡分開記錄 `user_id` 與 `client_id`／`grant_id`。

不建議把 Agent 做成可邀請進帳本的成員。實付／分攤綁真人 `user_id`。

### 5.4 人機核准與義務

Allow 之後仍可能要「先草稿、人按確認才落帳」。  
Cerbos 也指出：決策後的 obligation、撤回進行中授權，多數實作還沒做好。  
fin-tank 若要做，應做成產品流程，不要指望 PDP 順便提供核准佇列。

### 5.5 問帳與 MCP 同一套讀取過濾

開源常講 RAG retrieval filter。  
fin-tank 的問帳是 session 全讀，而且讀得到貸款、退休、持倉；MCP 多數還沒開這些工具。  
導入 PDP 後，仍要決定問帳能不能看到哪些域，以及之後 MCP 是否對齊。

### 5.6 Cloudflare Workers 上的引擎選型

| 方案 | 適合 fin-tank？ | 原因 |
|------|-----------------|------|
| 內嵌 `authorize()` | 建議先走這條 | 關係圖淺：本人 + 帳本／投資簿成員 |
| Cerbos／Cedar 當外部 PDP | 可評估，非第一優先 | 政策可熱更新，但 Pages Functions 要多一個判定依賴 |
| OpenFGA／SpiceDB | 目前偏重 | 通常是獨立服務；現況沒有深層組織階層 |

直接搬一套 Zanzibar，對「本人 + 成員角色」的模型成本高於收益。

---

## 6. 標準本身也還沒補完

就算跟齊開源與 MCP 規格，下面幾項仍在演進：

- Token 裡沒有穩定欄位表達「這個 Agent 正在代表哪個使用者」。RFC 8693 `act` 可用，但跨系統尚未普及。
- 跨組織委託仍無通用解。
- 子 Agent 再授權時，權限只能縮小。這需要交易級 token 或任務 grant，OAuth scope 做不到。
- Prompt injection 不是授權問題。政策能擋越權 tool call，擋不住模型被誘導去呼叫它本來就有權的工具。
- MCP 新規格把 CIMD 列為 SHOULD，DCR 降為相容用途。fin-tank 目前只有 DCR。

這些不構成現在就要上 GNAP 或 Transaction Tokens 的理由。先把單跳「使用者 → 一個 MCP client → fin-tank」做對。

---

## 7. 建議補進後續設計的項目

若參考開源，建議學模式，不必先上 OpenFGA。無論最後走保守稿或整套重寫稿，AI 場景至少應補：

1. **每次 MCP／問帳呼叫都做確定性判定，並看參數。**
2. **`tools/list` 只露出這個 grant 能叫的工具。**
3. **Grant 可限縮到帳本／水箱，並可設到期。**
4. **稽核同時記使用者與 Agent client。**
5. **高風險寫入走人核准。** 至少先涵蓋刪除、邀請、匯出；大額記帳是否納入另審。
6. **補 CIMD，DCR 當相容路徑。**
7. **任務級／限時授權列為後續，不進第一刀。** 例如「這一小時只能記某一本帳」。

共享角色與記帳規則繼續留在現有 kernel。開源 PDP 最多當判定器，取代不了這些規則。

---

## 8. 和前兩份稿的關係

| 項目 | 保守稿 | 整套重寫稿 | 本缺口稿 |
|------|--------|------------|----------|
| 目的 | 先統一授權檢查 | 連 Authentication 一起重寫 | 對照開源，列出 AI 場景仍缺什麼 |
| 是否選定路線 | 一條候選路線 | 另一條候選路線 | 不選定路線 |
| 對開源的態度 | 未展開 | 提到 CIMD、稽核、資源限縮 | 系統對照 OpenFGA／Cerbos／MCP 規格 |
| 建議用法 | 若走小步收斂 | 若走整套重寫 | review 時當缺口清單，補進被選中的那份稿 |

建議 review 順序：

1. 先看本檔，確認哪些缺口要進目標架構。
2. 再決定走保守稿或整套重寫稿。
3. 把第 7 節勾選項寫回被選中的那份稿。
4. 通過後才 Spec Kit。

---

## 9. 請 review 的問題

請直接在這份檔上改，或回覆要調整的點。

1. 第 7 節七項裡，哪些必須進第一期，哪些可後補？
2. Agent 是否維持「使用者委託」，只在稽核裡分開記錄 client？還是要做獨立 Agent 上限？
3. 參數級政策（金額門檻、指定帳本）要寫進 `authorize()`，還是留在工具業務驗證？
4. 高風險核准第一期要涵蓋哪些動作？
5. 是否同意先內嵌 `authorize()`，暫不引入 OpenFGA／Cerbos 服務？
6. 本檔路徑 `specs/authz-ai-oss-gaps.md` 是否可接受？

---

## 10. 下一步

1. Review 本檔與前兩份稿。
2. 選定路線，把確認要做的缺口寫回該路線稿。
3. 通過後才對第一刀跑 Spec Kit。
4. Analyze 通過後才 implement。Orca 上 `project-implementer` 若仍 live，由 coordinator 派發。

規劃與本審查稿：**local**（coordinator）。尚未派發 implementer／checker／reviewer。
