# 需求規格與功能列表 (Requirements & Feature List)

本文件定義產品**行為真相**（範疇、使用者故事、功能模組）。完成／不做狀態見 [roadmap.md](./roadmap.md)；結構債見 [codebase-health.md](./codebase-health.md)。技術棧：TypeScript、`currency.js`、桌機優先自適應、觸控優先、多端 LWW 同步。

---

## 1. 專案願景 (Project Vision)

「fin (Finance Tank)」是一個**本機優先的流水總帳、自適應多幣別水箱與收支分類管理器**。
- **全 TypeScript 開發 (TypeScript-First)**：前端元件、後端 Pages Functions API、以及所有工程腳本（如測試與資料匯入 Harness）均強制使用 TypeScript 撰寫，確保型態安全與一致性。
- **貨幣運算精度保障 (Decimal Precision)**：引入 `currency.js` 處理所有的收支加總與金額運算，避免 JavaScript 原生浮點數累加產生的微小精度偏差，確保財務數據的絕對精準。
- **多幣別資產水箱 (Multi-Currency Support)**：支援自訂水箱的本位幣別（如台幣 `TWD`、美金 `USD`）。資產卡片顯示該水箱的原生幣別餘額，主儀表板則依據最新匯率折算為台幣進行總資產加總。
- **兩級匯率快取保護機制 (Exchange Rate Cache)**：
  - *後端快取 (D1 TTL Cache)*：Cloudflare Pages 後端 API 對外部匯率進行「最少 1 小時過期快取 (TTL)」，保護外部 API 流量不超標。
  - *前端輪詢 (15-Min Polling)*：前端網頁開機時立即拉取後端快取匯率，且每 15 分鐘定時向後端 API 輪詢更新本地 LocalStorage 快取，兼顧資料即時性與離線可用性。
- **總帳優先（Transaction）**：所有個人資料皆以單筆交易記錄（Transaction UUID）儲存，系統所有水位、月度收支小計皆為此流水總帳的即時計算投影。用語見 [glossary.md](./glossary.md)。
- **共享帳本 (Shared Ledgers)**：獨立於總帳。`LedgerExpense` 可記**支出／收入**（`entry_type`）；金額直填台幣／外幣／手續費（收入不收手續費）。支出可記 **實付**（`pay_splits`：誰先付多少）與 **分攤**（`cost_shares`：誰負擔多少，可只選部分對象、金額可自訂）；收入只記撥入實付。實付／分攤對象 = **已接受邀請的會員** ∪ **未註冊分攤參與者**（owner 僅填顯示名稱新增；不需帳號、不能登入改帳；`linked_user_id` 預留）。合計顯示支出／收入／淨額；另有帳本內**結算**（實付−分攤；不進個人總帳）。`payer_user_id` 為主實付快取。**帳本科目 per ledger**。期間不進主流水、不扣水箱。Owner 可「關閉帳本」；共享帳本列表可切換檢視已關閉帳本（唯讀明細／收據），Owner 亦可於明細或設定 reopen。**不做**「結算進總帳」寫入日常 `Transaction`。多人分攤 UI 以「會員＋參與者 ≥ 2」為準（表單有「快速平分」全員均分）。流水可附**多張收據圖**（≤8；R2；客戶端壓縮；軟刪清檔）。**不做**語音／貼上草稿預填。
- **外幣與鎖定匯率（日常）**：日常記帳可選幣別並寫入 `exchange_rate`；水位與月投影優先單筆匯率。共享帳本不依賴匯率換算（可選用匯率表預填台幣）。
- **水箱 vs 科目 vs 持倉**：水箱類型（`TankTypeDefinition`）為可 CRUD／可同步實體，預設 `cash`／`credit_card`；`Tank.type` 存類型 id，行為由 `classification`／`can_payoff`／`can_use_for_investment` 決定。投資為 `Instrument` + `Position`。試算表科目記費用／配息／已實現損益。使用中的類型禁止刪除。
- **動態帳戶與科目系統 (Dynamic Tanks & Categories)**：使用者可自由定義「水箱類型」「水箱帳戶」與「記帳科目分類」，系統自動依此結構產生財務匯總。
- **自適應佈局**：≥768px 桌機／平板以 **react-router** 分工作區；&lt;768px 為 [`MobileLayout`](../apps/web/src/widgets/mobile-shell/ui/MobileLayout.tsx)（總覽｜個人｜共享｜更多）。規範見 [mobile-ui.md](./mobile-ui.md)。
- **觸控優先設計 (Touch-First UX)**：針對觸控平板與手機，使用 CSS `@media (pointer: coarse)` 自動調大點擊面積（至少 44x44px）、移除懸停依賴、並以單擊代替雙擊編輯。
- **排程與防重 (Idempotent Scheduler)**：支援收支、轉帳、投資三種規則；週期含每日／每週／每月／每年，以及自訂年／月／週／日間隔。日期依排程 `timezone`（建立時的裝置 IANA 時區）解讀，**寫入 D1 時轉成 UTC ISO**；讀回再轉本地日曆日。本機在 **pull 合併後** 以決定性交易 ID（`schedtx-{ruleId}-{YYYY-MM-DD}`）補登漏掉期次。
- **遠端同步**：資料備份於 Cloudflare D1；session 綁定 **`user_id`**、LWW。寫入經 `requestSyncOnWrite` debounce → push；列表／統計讀取走專用 GET＋TanStack Query（見 [react-query-read-model.md](./react-query-read-model.md)）。API：`/api/sync?scope=personal|ledgers|all`。WS dirty → 直接 invalidate；斷線仍 poll／focus heal。
- **多租戶（Per-user）**：Email＋密碼註冊／登入；HttpOnly session cookie。業務表皆含 `user_id`（複合鍵 `(user_id, id)`）。`ledgers.user_id` = 建立者（owner）；`ledger_categories` 另含 `ledger_id`。本地 persist key 為 `fin_tank_state:<userId>`；升級時自動清除舊版 `fin_tank_state`。註冊可依 `REGISTER_MODE`（`open`／`invite`／`closed`）限制；`invite` 使用一次性 `registration_invites`（與共享帳本 `ledger_invites` 分開，token 底層共用）。
- **收據上傳防護**：R2 非公開；`RECEIPTS_ENABLED` 可緊急關閉 POST；每用戶／UTC 月 **200MB** 硬額度（`receipt_upload_usage`）；建議 Cloudflare Budget alert $1（僅通知）。
- **離線本地儲存**：登入後離線讀寫寫入該用戶的 `localStorage`。
- **共享邀請／成員（帳本與投資簿同一套規則）**：寫入矩陣、owner 才能管邀請、每 kind 分開的小時限流，前後端各一份 kernel（`#fn/sharing`、`apps/web/src/shared/sharing`）。D1 表與 HTTP 路徑仍分 `ledger_*`／`portfolio_*`。共享頁是「帳本｜投資」兩子區。詳見 [roadmap.md](./roadmap.md) 與 [specs/067-sharing-kernel.md](../specs/067-sharing-kernel.md)、[specs/119-sharing-converge.md](../specs/119-sharing-converge.md)、[specs/126-sharing-shell-converge.md](../specs/126-sharing-shell-converge.md)。

---

## 2. 自適應佈局與架構 (Adaptive Interface)

### 目錄慣例（Feature-Sliced Design）

> **現行：** FSD Phase 0–6 已完成。新手導讀（目錄樹、六層、Fallow、決策流程）：[fsd.md](./fsd.md)。

前端以**產品功能**分目錄，不以 desktop／mobile 平行兩棵 feature 樹：

| 位置 | 職責 |
|------|------|
| `apps/web/src/features/<feature>/` | 領域 UI（動詞 slices：`add-transaction`／`manage-*`／`month-report`／`manage-portfolio-books`…）；桌機與手機**共用** |
| `apps/web/src/widgets/`／`pages/` | 佈局殼與組裝；路由頁 `pages/{login,dashboard,personal,share,schedule,retirement,settings,more}` |
| `apps/web/src/app/App.tsx` | 依寬度選擇登入閘道；已登入以 react-router 掛工作區 |

**桌機路由（≥768px，登入後）**

| 路徑 | 左側導覽 | 內容 |
|------|------------|------|
| `/dashboard` | 總覽 | 登入預設；淨資產三塊、本月結餘、記帳、近期流水、共享捷徑（`DashboardPage`） |
| `/personal` | 個人 | 三欄：水箱｜（貸款＋投資堆疊）｜流水；手機從屬切換 **流水｜帳戶**（帳戶頁垂直堆疊水箱、貸款、投資） |
| `/share` | 共享（帳本｜投資） | 左列表右明細（inline）；`?ledger=`／`?book=` 選取、`?new=1`／`?newBook=1` 新增；邀請接受後導向此處 |
| `/schedule` | 排程 | `widgets/schedule-workspace`（規則 CRUD／補登） |
| `/retirement` | 退休 | `widgets/retirement-workspace`（資產池／台灣三層年金／貸款期滿釋放／可切換 SWR 與年金扣除之生活費、被動收入及最終資產目標試算） |
| `/settings` | 設定（側欄上方） | 獨立設定頁（`SettingsPage`，複用 `widgets/settings-drawer` 之 `SettingsPanel`：帳戶／密碼／分類與科目／已關閉共享帳本／邀請註冊／代理授權／資料） |

**不要**建立 `features/desktop` 與 `features/mobile` 對拷整棵業務樹。裝置差異應落在殼層編排與少數頁面級元件；狀態與寫入仍走 `apps/web/src/shared/model/finance`。Agent 短規則見 [`.agents/AGENTS.md`](../.agents/AGENTS.md)「Frontend directory layout」。

### A. 桌機與平板自適應工作區
- **總覽 `/dashboard`**：淨資產（水箱／個人持倉／共享持有分開顯示）、本月收入／支出／結餘、就地「記帳」、近期個人流水、進行中共享帳本與共享投資捷徑。
- **個人 `/personal` 三欄**（寬度 > 768px）：
  - **左欄（財務水箱）**：依水箱類型名稱分組的水位摘要、可結清類型的一鍵結清（同步狀態在 Header）。
  - **中欄（貸款＋投資）**：上個人貸款；下個人投資持倉（股票／ETF／基金；買賣扣可投資水箱）。
  - **右欄（流水）**：上方工具列（**記帳**、**統計**）；下方為**交易流水**列表。匯率表、管理設定、同步狀態在 Header（各工作區共用）。
  - **投資（共享）**：另見 **`/share` → 投資** 共享投資簿（不扣水箱；與個人持倉並存）。
  - **共享 `/share`**：左 [`LedgerBooksPanel`](../apps/web/src/features/manage-ledgers/ui/LedgerBooksPanel.tsx) 列表、右 [`LedgerBooksDrawer`](../apps/web/src/features/manage-ledgers/ui/LedgerBooksDrawer.tsx) **inline** 明細（非抽屜）；`?ledger=` 選取。桌機主欄為「統計明細」→ 帳本明細（右欄 tab 不變）；**統計明細**開右側抽屜（合計卡／結算／依科目＋近期明細，`LedgerStatsReport`）；手機操作列「統計」底部 dialog 同內容。
  - **設定頁（`/settings`）**（桌機側欄上方獨立頁；窄螢幕導至 `/more?tab=settings`）：帳戶（銀行／水箱）、密碼、分類與科目、**共享帳本**（已關閉列表＋重新開啟）、邀請註冊、代理授權、資料（匯入匯出／強制重新同步）；排程走 **`/schedule`**，匯率表於側欄底部以抽屜開啟。
  - **銀行／繳費**：銀行可記出帳日；因單一銀行可有多張信用卡，帳單繳費統一在銀行下走 `pay-bank-bill`。單卡對帳付帳單（`payCreditCardBill`：沖銷已記卡債＋差額支出）僅留 store／測試相容，不另掛 SPA UI。對帳單解析欄與規則集合已拆除（產品不讀寫）。
  - **不做**語音／貼上記帳草稿（舊 `/api/parse-expense` 已移除）；**不做**對帳單 OCR／上傳對帳。
- **平板觸控優化**：當在寬螢幕平板上（寬度 > 768px，但主要為觸控 coarse 指標，例如 iPad）執行時，個人頁維持三欄網格，但互動模式自動切換為**觸控優先**（免除滑鼠懸停依賴，點擊卡片直接彈出記帳面板，觸控目標大於 44x44px）。虛擬鍵盤收合後以固定殼層＋`iosKeyboardViewportFix` 重置捲動，避免畫面停在偏移位置。

### B. 手機版分頁佈局
- **佈局結構**：底欄於 [`MobileLayout.tsx`](../apps/web/src/widgets/mobile-shell/ui/MobileLayout.tsx)：**總覽｜個人｜共享｜更多**。
- **個人**：從屬切換 **流水｜帳戶**；帳戶頁垂直堆疊水箱、貸款、個人投資。
- **更多**：`/more` 單一頁面（`.ft-subnav` 標籤切換 **帳號｜排程｜退休規劃｜設定｜匯率**，URL 參數 `?tab=account|schedule|retirement|settings|rates`）。帳號頁提供身分資訊與登出；排程／退休規劃／設定／匯率無縫內嵌於分頁中。窄螢幕舊 `/schedule` 正規化至 `/more?tab=schedule`，舊 `/retirement` 正規化至 `/more?tab=retirement`。
- **共享**：list→detail；帳本｜投資為從屬切換。
- **桌機**：左側導覽為設定（獨立頁 `/settings`）＋總覽｜個人｜共享（帳本｜投資）｜排程｜退休；匯率表於側欄底部以抽屜開啟。
- **互動設計**：導覽與主 CTA 觸控 ≥ 44px。細節見 [mobile-ui.md](./mobile-ui.md) 與 [specs/047-mobile-ui-polish.md](../specs/047-mobile-ui-polish.md)。

---

## 3. 功能模組一覽

| 功能模組 | 詳細描述 |
| :--- | :--- |
| **動態水箱與科目管理** | 水箱 CRUD（名稱／動態類型／幣別／軟刪）；類型管理（資產／負債、結清、投資出入金）；科目群組 CRUD。個人持倉與共享投資簿並存。 |
| **桌機工作區路由** | `/dashboard`／`/personal`／`/share`／`/schedule`／`/retirement`／`/settings`；左側導覽；同一 Zustand store。 |
| **桌機與平板自適應工作區** | 個人頁三欄（水箱｜貸款＋投資｜流水）；共享獨立頁；觸控粗糙指標優化。 |
| **設定頁（`/settings`）** | 桌機左側欄上方獨立頁／手機 `/more?tab=settings`，共用 `SettingsPanel`；含帳戶／密碼／分類與科目／已關閉共享帳本／邀請註冊／代理授權／資料；排程見 `/schedule`。 |
| **財務收支明細抽屜** | 側邊抽屜進行交易新增／**修正**／刪除；可選轉帳。「投資」群組記費用／配息／已實現；標的加減碼見持倉／共享投資簿。手動表單，無草稿 LLM。 |
| **水箱轉帳** | 資產↔負債等轉帳仍用 `dest_tank_id`；投影略過。 |
| **共享投資簿** | `/share` 投資子 tab；含「資本帳戶」（按年滾本金；報酬＝年獲利÷（年初本金＋年增資））與獨立「投資持倉」（股票／ETF／基金分類篩選、買賣／配息交易流水、移動平均成本與防賣超重播、手動與官方價格來源同步；方案 1A 不自動改動資本權益）；不扣個人水箱，與個人持倉並存、不鏡像。 |
| **個人投資持倉** | `/personal` 第 2 欄貸款下方＋手機「投資」；`instruments`／`positions`（含 `asset_class`）；買賣扣可投資水箱；基金與 ETF 支援現金配息／DRIP 再投資與持倉詳情累計配息及作廢刪除；支援自動同步價格（`sitca_fund` 境內基金統編、`tdcc_fund` 境外基金 ISIN、`tw_stock` 台股／ETF、`us_stock` 美股 Finnhub；開頁 >24h／到期定期定額／手動同步，略過隱藏標的並核對幣別，詳見 [ADR 148](adr/148-official-fund-nav.md)、[ADR 140](adr/140-tw-stock-price-sync.md)、[ADR 147](adr/147-us-stock-price-sync.md)）；淨資產含持倉市值。 |
| **個人貸款** | `/personal` 貸款區塊（非水箱）；初貸／餘額／期付／起訖／寬限期；利率沿革；本息兩筆自選科目自動扣款（自建立日 `debit_from_date` 起、不回溯起息日前流水）；提前清償。淨資產不扣貸款餘額。 |
| **系統科目** | 群組「系統」或科目名「初始化」不計入月度收支／總覽統計，但仍影響水箱水位與淨資產。 |
| **排程與防重** | 主入口 `/schedule`；收支／轉帳／投資買入；v2 規則補登＋決定性 ID；舊規則引導重建。 |
| **雙級匯率快取引擎** | 後端 `/api/rates`：D1 至少 1h TTL；前端開機載入＋每 15 分鐘輪詢。 |
| **Cloudflare D1 同步** | 寫入 push＋LWW；讀取專用 GET＋RQ invalidate。個人 invest／共享 `portfolio_*` 皆可同步。本地 Wrangler `--persist-to=.wrangler/state`。 |
| **負債結清／付帳單** | 可結清水箱提供「付款」：輸入本月帳單額，沖銷已記卡債（`system-payoff` 轉帳，不進試算），差額記一般支出（進試算），避免與已刷卡費用重複計算。 |
| **設計系統介面** | Panda CSS（`apps/web/theme/ft-token-values.ts` → `--ft-*`）與原生 CSS；暖石地面、暖紙卡片與暖褐側欄。 |
| **JSON 資料備份與還原** | 一鍵匯出／匯入 JSON。 |
| **聊聊** | 已登入工作區右下角助理。可用日常口語查帳，亦支援單張圖片（收據／帳單／截圖）多模態解讀與草稿預填（圖片僅供當次分析、不永久儲存）；新增財務事件先顯示可改正草稿，確認後才寫入。範圍為既有畫面能新增的個人流水、繳卡／轉帳、個人持倉買賣與配息、共享帳本明細、共享投資簿資本異動、貸款提前清償。不做主檔新增、刪改既有紀錄、邀請或共享帳本收據附件上傳。 |
| **手機版分頁佈局** | `MobileLayout`；規範見 [mobile-ui.md](./mobile-ui.md)。 |

---

## 4. 非功能性需求 (Non-functional Requirements)

- **代碼品質**：全專案強制使用 Biome 進行 Linter 與 Formatter 校正，確保代碼一致性。
- **測試覆蓋**：
  - 狀態運算與水位換算邏輯必須有單元測試（Vitest）。
  - 使用者核心路徑（記帳、轉帳、排程自動觸發與多端防重、Cloudflare 增量同步與衝突解決）必須有 E2E 測試驗證（Playwright）。
  - 分層、優先佇列與指令見 [testing.md](./testing.md)。
- **載入效能**：首頁 LCP (Largest Contentful Paint) 需在 1.5 秒以內，以發揮離線 PWA 的快速體驗。
- **無礙體驗**：互動元件（如記帳 Modal、排程設定面板）必須符合 WAI-ARIA 輔助規範（透過 Ark UI 自動實現）。
- **觸控優先優化 (Touch-First UX)**：針對觸控裝置（手機與平板/Pad）使用 CSS `@media (pointer: coarse)` 技術，自動停用懸停依賴、放大觸控區域至至少 44x44px，並以單擊代替雙擊編輯。
- **Git 提交規範 (Commit Conventions)**：所有 Git 提交訊息必須遵循 **Conventional Commits (約定式提交)** 規範（如 `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`），以確保版本歷史的清晰與可讀性。
- **資料安全**：支援完全本地離線運作，資料傳輸至雲端時僅與使用者專屬的 Cloudflare D1 資料庫對接。
- **計算精準度 (Precision)**：使用 `currency.js` 處理所有金額、加總小計與百分比運算，徹底解決 JavaScript 雙精度浮點數精度問題，確保財務資料絕對正確。
