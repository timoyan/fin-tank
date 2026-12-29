# 149 聊聊：口語化分析與新增流水

Living spec. ADR [149](../docs/adr/149-colloquial-chat.md)。

## 1. Overview & Requirements

把已登入工作區的助理從「問帳」改稱「聊聊」。使用者可用日常口語查帳，也可用口語提出既有畫面本來就能新增的財務事件。系統先產出可改正的草稿，使用者確認後才寫入。輸入方式是打字，不含語音。

**已收斂設計確認**：
- 先顯示可改正草稿，確認後才入帳；`POST /api/chat` 不寫財務表。
- 口語新增只含財務事件。水箱、科目、標的、貸款契約、排程規則、新帳本／投資簿、邀請與收據上傳不在範圍。
- 共享投資簿目前只能新增資本異動（增資、減資、損益）。簿內買賣只回說明，不建可確認草稿。
- 產品畫面、命令面板與本次同步的產品文件一律稱「聊聊」。歷史 CHANGELOG 與舊 living spec 可保留當時用詞。

| ID | Requirement |
|----|-------------|
| FR-001 | 已登入工作區中，原「問帳」助理統一改稱「聊聊」，包含入口按鈕、面板標題、無障礙名稱、命令面板標題／說明／關鍵字與相關操作說明。使用者可見處不得再出現「問帳」。 |
| FR-002 | 「聊聊」保留改名前已提供的查帳與分析範圍：本月／跨月日常收支、投資進出、支出日曆、淨資產與水箱、單筆流水、共享帳本結算與明細、個人持倉與共享投資權益、年度配息、貸款、退休進度、淨資產歷史。 |
| FR-003 | 使用者能以日常口語提問；系統將口語對應到正確分析範圍後，只用該登入者當下可見的真實資料回答。 |
| FR-004 | 分析回答中的金額、日期與名稱來自當次查得的資料；資料不足或對不上時明確說明，不編造。 |
| FR-005 | 追問時重新取得所需資料，不把先前畫面上的金額當成新答案的依據。 |
| FR-006 | 使用者能以口語提出新增財務事件：個人日常支出／收入／轉帳、銀行層級繳卡、個人持倉買進／賣出、個人現金配息與再投資、共享帳本支出／收入明細、共享投資簿既有可新增的資本異動、既有貸款的提前清償。 |
| FR-007 | 系統先產出可核對的草稿，列出該類事件入帳所需的關鍵欄位；使用者確認前不寫入。 |
| FR-008 | 草稿中的關鍵欄位允許使用者在確認前改正。已唯一對上的水箱、科目、標的、帳本、投資簿、貸款、銀行、轉出／轉入與類型仍可改正。 |
| FR-009 | 口語缺少入帳必要資訊，或有多個同樣合理的對象且無法唯一判定時，追問或請使用者選擇，不猜測後直接入帳。 |
| FR-010 | 使用者確認草稿後，以與既有對應畫面相同的規則寫入，並更新該事件本來就會影響的餘額、持倉、帳本合計或貸款餘額。 |
| FR-011 | 寫入成功後，使用者能從該則聊聊回覆打開這筆紀錄的既有查看或修正入口。 |
| FR-012 | 同一草稿的重複確認只產生一筆財務事件。 |
| FR-013 | 系統區分查詢與記帳意圖；查詢不寫入。 |
| FR-014 | 聊聊不在這次範圍內刪除或修改既有紀錄、改市價、新增或修改主檔、邀請成員、上傳收據或改退休計畫。 |
| FR-015 | 未登入者不能使用聊聊的分析或記帳能力。 |
| FR-016 | 聊聊讀寫只作用在目前登入者有權處理的資料；共享寫入遵守既有成員角色、暫停共編與關閉狀態。 |
| FR-017 | 既有快捷提問、「新對話」、停止回覆、對話暫存與已驗證流水修正連結在改名後繼續可用。 |
| FR-018 | 手機與桌機都能完成改名後的分析與「草稿 → 確認 → 入帳」流程，且主要操作可點範圍不小於既有入口。 |
| FR-019 | 共享帳本明細不寫進個人總帳或扣個人水箱；共享投資簿異動不扣個人水箱或改個人持倉。 |

### User stories

- **US1**：桌機與手機入口、面板、命令面板都顯示「聊聊」，既有查帳仍可用。
- **US2**：口語提問對上正確分析範圍；未登入不能問；追問不沿用上一輪金額。
- **US3**：例如「午餐 120」先出草稿；確認後個人流水多一筆；取消不新增；改正科目或水箱後以確認當下草稿為準。
- **US4**：個人買進、共享帳本明細、貸款提前清償同樣先草稿再確認；唯讀共享成員不能寫入；主檔請求只回說明與既有入口。
- **US5**：同一段對話可先查後記；查詢不建草稿，記帳句提出草稿。

### Edge cases

- 同一句既像查又像記：提出草稿並請確認，確認前不寫入。
- 「一百二」「1.2 萬」可填入；「大概 200」這類不確定金額追問，不自行改成另一個數字入帳。
- 沒說日期：草稿預設台北當天，並顯示供確認。
- 沒說水箱、科目、標的、帳本或貸款：只有一個合理預設可標示建議；多個同樣合理時必須讓使用者選。
- 對不到既有主檔：草稿標示需選擇，確認前不可寫入，也不可順便新增主檔。
- 轉帳或繳卡必須能區分來源與去向。
- 沒有可記帳水箱：說明無法記帳，並引導去建立水箱。
- 確認當下資料已變更：拒絕寫入並說明原因。
- 同一草稿重複確認：只入帳一次。
- 串流中斷或重新整理：未確認草稿不得自動入帳。
- 共享帳本暫停共編：僅擁有者可確認寫入。已關閉的共享帳本或投資簿拒絕新增。

## 2. Data Model

既有財務表不改業務語意。新增草稿表，確認後寫入既有實體。

### ChatEventDraft（`chat_event_drafts`）

| Field | Rule |
|-------|------|
| `id` | 伺服器產生，對該使用者唯一 |
| `user_id` | 必須等於目前 session 使用者 |
| `kind` | `personal_cash`、`personal_transfer`、`bank_bill_pay`、`personal_invest_buy`、`personal_invest_sell`、`personal_dividend_cash`、`personal_dividend_drip`、`ledger_expense`、`ledger_income`、`portfolio_capital`、`loan_payoff`。`portfolio_invest_buy`／`portfolio_invest_sell` 提案時拒絕，不建可確認草稿 |
| `payload` | 該 kind 入帳所需欄位的 JSON，含 `fields`、`missing`、`choices` |
| `status` | `pending` → `confirmed` \| `cancelled` \| `expired` |
| `created_at` | 建立時間 |
| `expires_at` | 建立後 30 分鐘 |
| `confirmed_ref` | 確認成功後指向寫入結果的種類、id 與查看路徑；未確認為空 |

規則：
- 只有 `pending` 且未過期的草稿可確認或改正。
- 確認時重跑該 kind 的既有領域規則與權限；失敗則不寫入半套資料。
- 同一 `id` 確認成功後再確認，回傳同一 `confirmed_ref`。
- 取消後不可再確認。
- `payload` 不得包含其他使用者的內部資料。

既有 D1 用 `sql/migrate_chat_event_drafts_149.sql`。新庫見 `sql/schema.sql`。

### 確認後寫入的既有實體

- 個人日常流水、轉帳、繳卡、個人投資相關現金效果
- 既有標的的持倉；不新增標的主檔
- 共享帳本支出或收入；不扣個人水箱
- 共享投資簿資本事件；不扣個人水箱
- 既有貸款提前清償

提案時只讀本人可見的水箱、科目、標的、可寫入共享帳本／投資簿、進行中貸款與銀行。

## 3. API Contracts

站內 session。未登入一律 401。

### POST /api/chat

Request 仍為 `{ text, prior? }`。成功仍為 SSE。若本回合產生草稿，第一包 `context` 必須包含 `draft`：`id`、`kind`、`status`、`expires_at`、`fields`、`missing`、`choices`。

- 查詢回合可以沒有 `draft`。
- 有 `draft` 時，助理文字只說明草稿，不得聲稱已入帳。
- 模型不得在此入口直接寫入財務事件。
- 給模型的 tool 訊息只帶草稿的 `id`、`kind`、`status`、`fields`、`missing`；完整 `choices` 留給前端草稿卡。

### PATCH /api/chat/drafts/:id

確認前改正草稿。僅本人、僅 `pending` 且未過期。Request: `{ fields: { ... } }`。成功回傳更新後的 draft。

### POST /api/chat/drafts/:id/confirm

- 第一次成功：寫入對應財務事件，draft 變 `confirmed`，回傳 `{ draft, result }`，`result` 含種類、id 與既有查看路徑。
- 再次確認同一已成功草稿：200，回傳同一 `result`，不新增第二筆。
- 已取消或過期：409。
- 權限不足、帳本關閉、資料已變更：403 或 409，不寫入。

### POST /api/chat/drafts/:id/cancel

取消草稿。僅本人、僅 `pending`。成功後不可確認。

### UI contract

- 入口、標題、無障礙名稱：`聊聊`
- 有 pending 草稿時，面板顯示可改正欄位、確認、取消
- 確認成功後提供既有查看／修正入口
- 手機與桌機同一套流程；主要按鈕至少 44px

## 4. Architecture & ADR Link

決策見 [ADR 149](../docs/adr/149-colloquial-chat.md)。相關檔案：

- **對話與提案**：`apps/web/functions/api/chat.ts`、`apps/web/functions/lib/chatReads/`、`apps/web/functions/lib/chatWrites/`
- **草稿 API**：`apps/web/functions/api/chat/drafts/[id].ts`、`confirm.ts`、`cancel.ts`
- **前端**：`apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.tsx`、`ChatDraftCard.tsx`、`chatHelpers.ts`、`apps/web/src/features/command-palette/model/commands.ts`
- **Schema**：`sql/schema.sql`、`sql/migrate_chat_event_drafts_149.sql`
- **測試**：`apps/web/functions/api/chat.test.ts`、`chat.drafts.api.test.ts`、`apps/web/functions/lib/chatWrites/*.test.ts`、`apps/web/src/widgets/settings-drawer/ui/ChatDraftCard.test.tsx`、`AiStreamPractice.ui.test.tsx`
