# 045 拆除對帳單解析殘留

Living spec for AI context. ADR: [docs/adr/045-strip-statement-remnants.md](../docs/adr/045-strip-statement-remnants.md)

## Overview & Requirements

對帳單 PDF／OCR／對帳上傳已從產品移除，但銀行型別、離線合併、個人同步與 D1 仍把解析規則當活資料：`statement_rules_text`／`statement_hints_json`、`bankStatementProfiles`（hydrate 還會用規則集合**新建銀行**）、`cathayDropRulesCarriedForward`。本 feature 停止讀寫這些殘留；新庫不再建規則表／解析欄；既有庫在產品發佈後再跑可重跑 DROP。銀行名稱、出帳日、繳費不變。順手拿掉記帳預設 `"checking_cathay"`，並清掉 CHANGELOG Unreleased 裡已刪功能條目。

| ID | Requirement |
|----|-------------|
| FR-001 | 銀行實體 MUST 只保留產品仍使用的屬性（至少：識別、名稱、大概出帳日、更新時間、刪除標記）。MUST NOT 再把對帳單解析說明或結構化解析提示當作銀行的有效欄位讀、寫、顯示或同步。 |
| FR-002 | 系統 MUST 停止維護獨立的「對帳單解析規則集合」（含離線副本、同步往返、新庫結構）。升級時 MUST 丟棄該集合，MUST NOT 用它新建或更新銀行。 |
| FR-003 | 系統 MUST 停止維護「既有國泰／舊標記銀行已帶入解析規則」一類一次性旗標；hydrate／合併時忽略，之後不再寫入離線副本。 |
| FR-004 | 個人同步 MUST 在銀行路徑上只運送仍使用的銀行欄位。規則集合 MUST 不再列入個人同步範圍。舊欄位若出現在傳入資料中 MUST 被忽略。 |
| FR-005 | 新空白庫的權威結構 MUST 不再建立對帳單規則表，也 MUST 不再為銀行建立解析專用欄。既有庫 MUST 有可重跑的清理步驟：拿掉規則表；銀行列不再被產品讀寫解析欄（欄位可刪除，或留下但永遠不再使用——以後者為可接受下限，以前者為目標）。 |
| FR-006 | 設定→帳戶的銀行表單 MUST 不再拷貝、展示或要求解析規則。出帳日與繳費入口 MUST 保持可用。 |
| FR-007 | 作用中產品文件（需求、store、sql 說明、roadmap／task 若仍寫「欄位留下相容」）MUST 改成「解析殘留已拆除」；MUST NOT 再指示維護者保留規則表「以相容解析」。 |
| FR-008 | 根目錄變更紀錄的 Unreleased MUST 不再把已移除的對帳單解析／對帳上傳列為即將上線。仍有效的未歸檔條目 MUST 保留可追溯性。 |
| FR-009 | 新增／編輯個人支出時，預設支付帳戶 MUST NOT 寫死舊示範國泰帳戶識別（含 `checking_cathay`）。固定行為：初次開啟為空白；重設表單後為空白，或第一個同幣別可用資金位置。此行為 MUST 有單元／元件測鎖定。 |
| FR-010 | 純邏輯變更（正規化銀行、persist 合併、同步範圍）MUST 帶測試：至少覆蓋「規則集合不建銀行」「銀行不再帶解析欄」「旗標可忽略」。 |

**Success**: SC-001 抽樣已有銀行的帳號，升級後銀行名稱與出帳日保留率 **100%**（不以規則集合新建任何銀行）。; SC-002 設定→帳戶與個人記帳路徑上，可發現的「對帳單解析／匯入對帳單／對帳上傳」入口與規則欄位數為 **0**。; SC-003 新空白庫與清理後的既有庫：規則集合列數為 **0**；同步一輪後離線副本也不再含該集合或一次性帶入旗標。; SC-004 繳費快樂路徑（有出帳日的銀行→繳費→紀錄可見）成功率 **100%**（與拆除前同一操作步驟）。; SC-005 變更紀錄 Unreleased 中，已刪對帳單解析／對帳上傳條目數為 **0**；至少保留繳費與同步分頁等仍有效條目的可點追溯。; SC-006 以含舊規則集合、無對應銀行的離線副本開啟，新建銀行數為 **0**。

## Data Model

## Bank（活）
| 欄位 | 必填 | 規則 |
|------|------|------|
| `id` | 是 | 穩定識別；本 feature 不改 |
| `name` | 是 | trim；空則「未命名銀行」 |
| `typical_statement_day` | 否 | `1`–`31` 或 `null`；非法 → `null`。空必須保持空，不得填預設日 |
| `updated_at` | 是 | LWW |
| `is_deleted` | 是 | `0`／`1` |
**禁止再出現在產品模型、persist 輸出、sync 運送（活欄）**：`statement_rules_text`、`statement_hints_json`。
過渡：遠端列若仍有這兩欄，GET `SELECT *` 可能帶回。`normalizeBank`／banks mapper **剝掉**，不得寫回 store。
## 自產品模型移除
### BankStatementProfile／`bankStatementProfiles`
舊獨立規則集合。Hydrate **丟棄**。**不得**依 name／id 對上銀行後寫入解析欄，也**不得**在沒有對應銀行時新建銀行。
### `cathayDropRulesCarriedForward`
舊一次性「國泰 dropRules 已帶入」旗標。Hydrate 忽略；persist 不再輸出。
## 不變
| 實體 | 本 feature |
|------|------------|
| FundingLocation | 不改語意 |
| BankBillPayment | 不改；仍 `bank_id` → Bank |
| 繳費／出帳日 UI | 仍用 `typical_statement_day` |
## Hydrate 狀態機
```text
persisted JSON
  → 讀 banks → normalizeBank（剝解析欄）
  → 見 bankStatementProfiles → 丟棄（不建行、不改行）
  → 見 cathayDropRulesCarriedForward → 丟棄
  → persist 輸出無上述三類殘留
```
## D1
**新庫（`schema.sql`）**
- `banks(...)` 無解析欄
- 不 `CREATE bank_statement_profiles`
**既有庫（產品發佈後）**
- `DROP TABLE IF EXISTS bank_statement_profiles`
- `ALTER TABLE banks DROP COLUMN statement_rules_text`
- `ALTER TABLE banks DROP COLUMN statement_hints_json`
順序見本 living spec Contracts（原 rollout-order）。
## 驗證
- 只有規則集合、沒有銀行 → `banks.length === 0`
- 銀行＋規則＋旗標 → 銀行名稱／出帳日不變；輸出無規則集合／旗標／解析欄
- `typical_statement_day: null` 保持 `null`

## API Contracts

### Contract: 離線 hydrate — 不從規則集合建銀行

`mergePersistedState`／`DEFAULT_STATE` 在升級後必須滿足下列不變量。

## 輸入可能仍有（舊 persist）

- `banks[].statement_rules_text`／`statement_hints_json`
- `bankStatementProfiles[]`（`id`／`name`／`rules_text`／`hints_json`／時間／刪除）
- `cathayDropRulesCarriedForward`

## 輸出必須

1. 每個銀行只含活欄（見 [data-model.md](../data-model.md)）。解析鍵不存在於輸出物件。
2. **沒有** `bankStatementProfiles` 鍵（或呼叫端讀不到該集合）。
3. **沒有** `cathayDropRulesCarriedForward`。
4. 不得因規則集合新增任何 `banks` 列。
5. 不得因規則集合改寫既有銀行的 `name` 或 `typical_statement_day`。
6. `typical_statement_day: null` 保持 `null`。

## 必測情境

| 輸入 | 期望 |
|------|------|
| 僅有 profiles、無 banks | `banks.length === 0` |
| banks + 同名／同 id profile | 銀行名稱／出帳日與輸入 banks 一致；無解析欄 |
| 帶 `cathayDropRulesCarriedForward: true` | 輸出無此旗標 |
| `normalizeBank` 帶 `statement_hints_json` | 回傳物件無該鍵 |

## 夾具

測試用 `SystemState` 片段**不得**再要求 `bankStatementProfiles: []`。

### Contract: 上線順序（產品 → DROP 規則表／欄）

與 008 相同精神：先讓正式站不再讀寫解析殘骸，再改既有 D1 結構。

## 必經階段

| 順序 | 階段 | 完成定義 |
|------|------|----------|
| 1 | 產品發佈 | 正式站已部署：銀行型別／persist／sync／BanksPanel 不再讀寫規則；無規則集合；無 Cathay 旗標 |
| 2 | 新庫 | `schema.sql` 無 `bank_statement_profiles`、`banks` 無解析欄（`db:local:reset` 即為此形） |
| 3 | 既有庫 DROP | 對仍有表／欄的遠端（及需要時本地）執行 `sql/migrate_drop_statement_remnants.sql` |
| 4 | 驗證 | 無規則表；`pragma table_info(banks)` 無解析欄；抽樣銀行名稱／出帳日／繳費仍可用 |

## 禁止

- 在階段 1 完成前對正式遠端 DROP 欄（舊 push SQL 仍 bind `statement_*` 會 500）
- 只改 `schema.sql`、不發佈停寫入的產品，卻對正式庫 DROP
- 因舊客戶端多推規則欄而 5xx

## 遷移腳本預期

- `DROP TABLE IF EXISTS bank_statement_profiles`（可重跑）
- `ALTER TABLE banks DROP COLUMN` 兩解析欄；欄已不存在時不得毀掉 `banks` 表（腳本註明／分步可略過）
- **不**刪銀行列、資金位置、繳費紀錄

## 回滾預期

- **DROP 前**：回滾＝撤銷產品發版；規則欄仍在但新客戶端不讀
- **DROP 後**：欄／表無法廉價還原；不需要還原（產品已不讀）。銀行列本身未刪。

### Contract: 個人同步 — 銀行（無解析殘骸）

範圍：`GET`／`POST` `/api/sync?scope=personal|all` 的 `banks` 與已刪的 `bankStatementProfiles`。LWW 仍以 `updated_at` 為準。

## 活欄（banks）

客戶端與伺服器運送／寫入僅：

| 欄位 | 說明 |
|------|------|
| `id` | 主鍵一部分（與 `user_id`） |
| `name` | 機構名 |
| `typical_statement_day` | `1`–`31` 或 `null` |
| `updated_at` | LWW |
| `is_deleted` | `0`／`1` |

## GET

- **不得**再查或回傳 `bankStatementProfiles`（含空陣列佔位）。
- `banks` 列若底層仍有 `statement_*`（欄未 DROP），mapper **必須剝掉**再進 `data.banks`。
- 其餘個人表契約不變。

## POST

- `changes.banks[]`：INSERT／UPDATE **不得**寫 `statement_rules_text`／`statement_hints_json`。
- `changes.bankStatementProfiles`：忽略（當不存在）。
- 銀行物件上多出來的解析鍵：忽略，不 5xx，不擋同批其他個人列。
- 名稱／出帳日衝突：`WHERE excluded.updated_at > banks.updated_at`（既有 LWW）。

## 客戶端

- `PERSONAL_CHANGE_KEYS`（SPA 與 `#fn/syncScope`）**不含** `bankStatementProfiles`。
- `runClientSync` 不得組或推該集合。
- merge 遠端 `banks` 時走 `normalizeBank`（剝欄）；不得 merge 規則集合。

## 過渡

舊客戶端仍推規則集合或規則欄時，新服務保持 2xx（業務錯誤除外）且不把規則寫入 D1。

## Architecture & ADR Link

不新增 feature slice。殘留清在既有 finance persist／sync／BanksPanel。遷移 SQL 仿 008：與「先產品後 DROP」分開檔案。

Key decisions:
- **1. Bank 是否保留解析欄（型別相容）**: `Bank` **刪除** `statement_rules_text`／`statement_hints_json`。`normalizeBank` 即使輸入仍帶這些鍵也**不得**拷貝到輸出。 - **Rationale**: FR-001。現行 GET 是 `SELECT * FROM banks`，欄未 DROP 前列仍會回來；剝欄必須在正規化，不能靠「型別可選」假裝相容。 - **Alternatives considered**: 保留 optional 欄「只不相容 UI」→ 同步與 persist 會繼續運送殘骸，正是本 feature 要拆的。
- **2. 規則集合（`bankStatementProfiles`）**: 從 `SystemState`／DEFAULT_STATE／mergeServer／sync 個人鍵／`runClientSync` **整段移除**。`mergePersistedState` **丟棄** `parsed.bankStatementProfiles`，並**刪除**「依 profile 合併或新建銀行」迴圈。 - **Rationale**: FR-002、SC-006。040 已把規則併進銀行；解析已刪後再從 profile 建銀行會變幽靈機構。 - **Alternatives considered**: 保留空陣列在 state → 仍進 sync 與測試夾具；只停 UI、保留 hydrate 合併 → 升級仍可能新建銀行。
- **3. `cathayDropRulesCarriedForward`**: 自 `SystemState` 刪除。hydrate **忽略**；回傳物件與 `...restParsed` **不得**再寫回該旗標。 - **Rationale**: FR-003。解析器與 carry-forward 合併已隨 `f45fdc3` 消失，旗標只佔 persist。 - **Alternatives considered**: 留著永遠 true → 無讀取者，徒增 persist 噪音。
- **4. Sync 契約**: - 前後端 `personal` 鍵表拿掉 `bankStatementProfiles` - `sync.ts` 回應 `data` 不再備這個空陣列 - banks pull：mapper 只保留活欄（id／name／typical_statement_day／updated_at／is_deleted） - banks push SQL：**不再** INSERT／UPDATE `statement_*`；傳入多餘鍵忽略 - 舊客戶端仍推規則集合或規則欄：忽略，不 5xx、不擋同批其他個人列 - **Rationale**: FR-004。Pull 本來就沒查 `bank_statement_profiles`（永遠 `[]`）；活著的是 push SQL 與客戶端集合。 - **Alternatives considered**: 新 sync scope → 過重；對舊欄 4xx → 過渡期舊分頁會整批失敗。
- **5. Schema 與上線順序**: 1. 先發佈不再讀寫規則的產品 2. 再對既有庫跑 `sql/migrate_drop_statement_remnants.sql`：`DROP TABLE IF EXISTS bank_statement_profiles`；`ALTER TABLE banks DROP COLUMN` 兩解析欄（腳本註明可重跑／欄已不存在則略過） 3. `schema.sql` 新庫：無表、無欄 4. `schema_reset.sql` 保留 `DROP TABLE IF EXISTS bank_statement_profiles` - **Rationale**: FR-005 目標＝刪欄；下限＝停讀寫。若舊 push 仍 bind 已刪欄，upsert 會 500。與 008「先產品後 DROP」一致。 - **Alternatives considered**: 同一瞬間對正式庫 DROP＋舊客戶端仍在 → 拒絕；永遠留欄 → 允許但不作為目標。
- **6. UI 與示範 id**: `BanksPanel` 不再拷貝 `statement_*`。`App.tsx` 不再訂閱 `bankStatementProfiles`。`TransactionListPanel` 初始 `newTxTankId` 改 `""`；`resetForm` 已走 `defaultTankIdForCurrency("TWD")`（第一個同幣資金位置或空）。 - **Rationale**: FR-006、FR-009。`"checking_cathay"` 是舊示範帳戶，新帳號沒有該 id。 - **Alternatives considered**: 記住上次使用帳戶 → 超出本拆除範圍。
- **7. CHANGELOG Unreleased**: 從 Unreleased **刪除**已移除解析／對帳上傳條目（`24a09ba`、`496fc7a`、`7d5ba09`、`8302cbc`、`275606b`、`b367475`、`f7e28d1`）。仍有效的 `ab44213`（sync cursor）與 `3f1d0d1`（繳費）依 `git log` 真實日期歸入對應日，或缺日期則留 Unreleased。兩者摘要不得改成 Removed。 - **Rationale**: FR-008／SC-005。`2026-08-17` 已有 `f45fdc3` Removed，不必把已刪 feat 繼續掛成即將上線。 - **Alternatives considered**: 把已刪條目搬到 2026-08-17 Removed 再列一次 → 重複；整段 Unreleased 清空 → 會誤刪繳費／分頁追溯。
- **8. 明確不做**: 不刪／不改寫 `specs/039`–`044` 本文；不拆 `wrangler.toml` AI binding；不動 AppContext 整包 store（下一項優化）。 - **Rationale**: spec Out of Scope。 - **Alternatives considered**: 順手拆 AI binding → 正式環境 binding 遺失風險，另案。

Full decision record: [docs/adr/045-strip-statement-remnants.md](../docs/adr/045-strip-statement-remnants.md).
