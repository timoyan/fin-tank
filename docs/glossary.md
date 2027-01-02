# 產品術語對照

**對象：** 寫 UI、文件、spec、agent 回覆時對齊用詞。  
**範圍：** 使用者面對的中文 + 代碼／表名對照。  
**不做：** 本檔不 rename 型別（`Ledger`／`FundingLocation` 等維持程式識別字）。

代碼真相：[apps/web/src/shared/model/finance/types.ts](../apps/web/src/shared/model/finance/types.ts)。領域短規則：[.agents/AGENTS.md](../.agents/AGENTS.md)（連到本檔）。產品敘述：[requirements.md](./requirements.md)。

---

## Canonical（先用這些）

| UI／文件中文 | 代碼／表 | 一句話 | 不要 |
|--------------|----------|--------|------|
| **水箱** | 投影 ent. `Tank`；寫入主體 `FundingLocation`／`funding_locations` | 有餘額、可進出金的位置；行為來自**水箱類型** | 「投資水箱」；把共享帳本当水箱 |
| **資金位置** | `FundingLocation` | **儲存／D1 名稱**，與水箱同一實體；使用者面對用「水箱」 | 當成比水箱更細的另一層 |
| **水箱類型** | `TankTypeDefinition`／`tank_types` | 可 CRUD；預設現金／信用卡；決定資產／負債、可否結清、可否投資出入金 | 當成固定 enum `asset`／`liability`（hydrate 會正規化） |
| **銀行** | `Bank` | 機構；可記出帳日；帳號／卡掛在水箱上 | 把銀行當水箱 |
| **帳戶** | 設定 tab／手機個人從屬 | **管理入口**＝銀行＋水箱；不是第三種實體 | 與水箱並列成另一資料層 |
| **交易流水**／日常交易 | `Transaction` | 個人總帳一筆；水位與月統計的投影來源 | 把 `LedgerExpense` 叫 Transaction |
| **科目** | `CategoryItem` | 個人 P&L 列（收支）；群組＝`CategoryGroup` | 「分類」有時指設定 tab，有時指群組——設定 tab 可叫「分類與科目」 |
| **共享帳本** | `Ledger`／`ledger_*` | L2：獨立於個人總帳；**不扣水箱** | English **ledger** 拿去講個人總帳；中文「帳冊」 |
| **帳本明細** | `LedgerExpense` | 帳本內支出／收入＋實付／分攤 | 與日常流水混稱「交易流水」 |
| **共享投資簿** | `PortfolioBook`／`portfolio_*` | 共編資本／成員＋獨立投資持倉與交易流水（`portfolio_instruments`／`portfolio_positions`／`portfolio_trades`，方案 1A）；**不扣水箱**；不與個人持倉鏡像 | 「共享水箱」「投資帳本」 |
| **個人持倉** | `Instrument`＋`Position` | 個人頁投資；買賣**扣可投資水箱** | 與投資簿混成一個 portfolio |
| **個人貸款** | `Loan`＋`LoanRatePeriod` | **不是**水箱；淨資產不扣餘額 | 做成負債水箱 |
| **排程** | `ScheduleRule` | 週期自動寫入日常交易（決定性 id） | |
| **月度統計** | month-report | 個人月投影／日曆 | 與帳本「統計明細」混為同一個報表 |
| **聊聊** | `POST /api/chat`、草稿 `/api/chat/drafts/:id` | 已登入助理：口語查帳，新增財務事件先出草稿、確認後才寫入 | 產品畫面再叫「問帳」；未確認就入帳 |
| **總帳優先** | 個人 `Transaction` 投影 | 水位／月統計皆由日常交易算出 | 口號 **Ledger-First**（易與共享 `Ledger` 撞名） |

**已過時（文件／相容碼仍可能出現）：** 扁平 `Tank` 寫入（`@deprecated`，請用 `FundingLocation`）；帳本狀態 `"settled"`（正規化成 `"closed"`）；`dest_tank_id`（實作多為 `dest_funding_id`）。

---

## 衝突拍板（2026-09）

1. **水箱 vs 資金位置 vs 帳戶**  
   使用者面對一律 **水箱**。設定「帳戶」＝銀行＋水箱的管理入口。文件／註解可寫「資金位置＝水箱的儲存名」。

2. **Ledger 一詞兩用**  
   產品：**帳本**＝共享 `Ledger`。架構改寫 **總帳優先（Transaction）**。英文 `Ledger*` 只指共享帳本。中文用 **帳本**，不用帳冊。

3. **流水**  
   「交易流水」只給個人日常 `Transaction`。帳本用「帳本明細」。投資買賣用「投資流水」，且不進日常主列表。

4. **結清 vs 結算 vs 關閉**  
   - **結清**：信用卡等 `can_payoff` 一鍵沖銷（`system-payoff`）。  
   - **結算**：帳本內實付−分攤（**不進**個人總帳）。  
   - **關閉**：帳本／投資簿 `closed`（舊 settled）。  
   三詞分開；禁止「結算進總帳」（L3／不做）。

5. **會員 vs 分攤對象**  
   `*Member`＝已接受邀請、可登入。`*Participant`＝未註冊、只填顯示名、可進分攤。不要都叫「成員」。

6. **新增 vs 新建**  
   使用者面對介面統一為 **新增**（如「新增帳本」、「新增投資簿」、「新增排程」）；勿混用「新建」。

---

## 其餘對照

### 共享帳本內部

| 中文 | 代碼 |
|------|------|
| 實付 | `pay_splits` |
| 分攤 | `cost_shares` |
| 主實付 | `payer_user_id` |
| 帳本科目 | `LedgerCategory`（per ledger，≠ 個人科目） |
| 角色 | owner／editor／viewer |
| 暫停 | `sharing_paused` |
| 會員 | `LedgerMember` |
| 分攤對象 | `LedgerParticipant` |

### 投資

| 中文 | 代碼 |
|------|------|
| 標的 | `Instrument`（個人投資） |
| 資產類別 | `asset_class`：股票／ETF／基金 |
| 持倉 | `Position`（個人投資） |
| 資本帳戶 | `PortfolioCapitalEvent`（本金／增資／減資／區段獲利） |
| 共享投資持倉 | `PortfolioBookInstrument`／`PortfolioBookPosition`／`PortfolioBookTrade`（簿內股票／ETF／基金與買賣配息流水，不自動改動資本權益） |

### 工作區／導覽

| 中文 | 路由 |
|------|------|
| 總覽 | `/dashboard` |
| 個人 | `/personal` |
| 共享 | `/share`（子：帳本｜投資） |
| 排程 | `/schedule`（手機在「更多」） |

### Sync／租戶（文件用）

| 中文 | 代碼 |
|------|------|
| 個人同步 | `scope=personal` |
| 共享同步 | `scope=ledgers`（含投資簿 poll 依賴） |
| 全量 | `scope=all` |
| 邀請註冊 | `registration_invites`（≠ 帳本邀請） |

**L2／L3：** L2＝現有共享帳本；L3＝分帳結算進個人水箱＝**不做**。

---

## 禁止詞

- 投資水箱  
- 結算進總帳  
- 把 `LedgerExpense` 當成 `Transaction`  
- 新文件再寫 Ledger-First（改「總帳優先」）  
- 使用者文案寫「帳冊」  
- 使用者文案把「資金位置」當成與水箱不同的東西  
- 產品畫面或新文件把助理叫「問帳」（一律「聊聊」；歷史 CHANGELOG 與舊 ADR 可保留當時用詞）  
