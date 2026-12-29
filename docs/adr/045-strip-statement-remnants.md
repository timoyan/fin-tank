# ADR 045: 拆除對帳單解析殘留

**Date**: 2026-09-27
**Status**: Accepted

## Context

對帳單 PDF／OCR／對帳上傳已從產品移除，但銀行型別、離線合併、個人同步與 D1 仍把解析規則當活資料：`statement_rules_text`／`statement_hints_json`、`bankStatementProfiles`（hydrate 還會用規則集合**新建銀行**）、`cathayDropRulesCarriedForward`。本 feature 停止讀寫這些殘留；新庫不再建規則表／解析欄；既有庫在產品發佈後再跑可重跑 DROP。銀行名稱、出帳日、繳費不變。順手拿掉記帳預設 `"checking_cathay"`，並清掉 CHANGELOG Unreleased 裡已刪功能條目。

## Decision

1. **1. Bank 是否保留解析欄（型別相容）** — `Bank` **刪除** `statement_rules_text`／`statement_hints_json`。`normalizeBank` 即使輸入仍帶這些鍵也**不得**拷貝到輸出。 - **Rationale**: FR-001。現行 GET 是 `SELECT * FROM banks`，欄未 DROP 前列仍會回來；剝欄必須在正規化，不能靠「型別可選」假裝相容。 - **Alternatives considered**: 保留 optional 欄「只不相容 UI」→ 同步與 persist 會繼續運送殘骸，正是本 feature 要拆的。

2. **2. 規則集合（`bankStatementProfiles`）** — 從 `SystemState`／DEFAULT_STATE／mergeServer／sync 個人鍵／`runClientSync` **整段移除**。`mergePersistedState` **丟棄** `parsed.bankStatementProfiles`，並**刪除**「依 profile 合併或新建銀行」迴圈。 - **Rationale**: FR-002、SC-006。040 已把規則併進銀行；解析已刪後再從 profile 建銀行會變幽靈機構。 - **Alternatives considered**: 保留空陣列在 state → 仍進 sync 與測試夾具；只停 UI、保留 hydrate 合併 → 升級仍可能新建銀行。

3. **3. `cathayDropRulesCarriedForward`** — 自 `SystemState` 刪除。hydrate **忽略**；回傳物件與 `...restParsed` **不得**再寫回該旗標。 - **Rationale**: FR-003。解析器與 carry-forward 合併已隨 `f45fdc3` 消失，旗標只佔 persist。 - **Alternatives considered**: 留著永遠 true → 無讀取者，徒增 persist 噪音。

4. **4. Sync 契約** — - 前後端 `personal` 鍵表拿掉 `bankStatementProfiles` - `sync.ts` 回應 `data` 不再備這個空陣列 - banks pull：mapper 只保留活欄（id／name／typical_statement_day／updated_at／is_deleted） - banks push SQL：**不再** INSERT／UPDATE `statement_*`；傳入多餘鍵忽略 - 舊客戶端仍推規則集合或規則欄：忽略，不 5xx、不擋同批其他個人列 - **Rationale**: FR-004。Pull 本來就沒查 `bank_statement_profiles`（永遠 `[]`）；活著的是 push SQL 與客戶端集合。 - **Alternatives considered**: 新 sync scope → 過重；對舊欄 4xx → 過渡期舊分頁會整批失敗。

5. **5. Schema 與上線順序** — 1. 先發佈不再讀寫規則的產品 2. 再對既有庫跑 `sql/migrate_drop_statement_remnants.sql`：`DROP TABLE IF EXISTS bank_statement_profiles`；`ALTER TABLE banks DROP COLUMN` 兩解析欄（腳本註明可重跑／欄已不存在則略過） 3. `schema.sql` 新庫：無表、無欄 4. `schema_reset.sql` 保留 `DROP TABLE IF EXISTS bank_statement_profiles` - **Rationale**: FR-005 目標＝刪欄；下限＝停讀寫。若舊 push 仍 bind 已刪欄，upsert 會 500。與 008「先產品後 DROP」一致。 - **Alternatives considered**: 同一瞬間對正式庫 DROP＋舊客戶端仍在 → 拒絕；永遠留欄 → 允許但不作為目標。

6. **6. UI 與示範 id** — `BanksPanel` 不再拷貝 `statement_*`。`App.tsx` 不再訂閱 `bankStatementProfiles`。`TransactionListPanel` 初始 `newTxTankId` 改 `""`；`resetForm` 已走 `defaultTankIdForCurrency("TWD")`（第一個同幣資金位置或空）。 - **Rationale**: FR-006、FR-009。`"checking_cathay"` 是舊示範帳戶，新帳號沒有該 id。 - **Alternatives considered**: 記住上次使用帳戶 → 超出本拆除範圍。

7. **7. CHANGELOG Unreleased** — 從 Unreleased **刪除**已移除解析／對帳上傳條目（`24a09ba`、`496fc7a`、`7d5ba09`、`8302cbc`、`275606b`、`b367475`、`f7e28d1`）。仍有效的 `ab44213`（sync cursor）與 `3f1d0d1`（繳費）依 `git log` 真實日期歸入對應日，或缺日期則留 Unreleased。兩者摘要不得改成 Removed。 - **Rationale**: FR-008／SC-005。`2026-08-17` 已有 `f45fdc3` Removed，不必把已刪 feat 繼續掛成即將上線。 - **Alternatives considered**: 把已刪條目搬到 2026-08-17 Removed 再列一次 → 重複；整段 Unreleased 清空 → 會誤刪繳費／分頁追溯。

8. **8. 明確不做** — 不刪／不改寫 `specs/039`–`044` 本文；不拆 `wrangler.toml` AI binding；不動 AppContext 整包 store（下一項優化）。 - **Rationale**: spec Out of Scope。 - **Alternatives considered**: 順手拆 AI binding → 正式環境 binding 遺失風險，另案。

9. **Structure** — 不新增 feature slice。殘留清在既有 finance persist／sync／BanksPanel。遷移 SQL 仿 008：與「先產品後 DROP」分開檔案。

## Consequences

- **Positive**: `Bank` **刪除** `statement_rules_text`／`statement_hints_json`。`normalizeBank` 即使輸入仍帶這些鍵也**不得**拷貝到輸出。 - **Rationale**: FR-001。現行 GET 是 `SELECT * FROM banks`，欄未 DROP 前列仍會回來；剝欄必須在正規化，不能靠「型別可選」假裝相容。 - **Alternatives considered
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
