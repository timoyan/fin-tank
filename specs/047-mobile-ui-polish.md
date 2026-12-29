# 047 窄螢幕 UI 打磨（layout／component）

Living spec for AI context. ADR: [docs/adr/047-mobile-ui-polish.md](../docs/adr/047-mobile-ui-polish.md)

## Overview & Requirements

全面重設寬度 &lt; 768 的資訊架構，對齊常見手機財務 App：**底欄 總覽｜個人｜共享｜更多**；個人只留從屬切換 **流水｜帳戶**（帳戶頁垂直堆疊水箱→貸款→個人投資）；「新增記帳」只在流水第一屏；**更多**為清單，排程／設定／匯率為全寬子頁＋返回更多。同步修好窄螢幕水箱明細／繳費／紀錄未掛載、觸控 &lt; 44、主從捲動。桌機 Header／三欄／設定抽屜不變。不新建 `features/mobile`、不改財務 store／產品邊界。 技術手段：`MobileLayout` 底欄改掛 `/more`；新增 `pages/more`＋`widgets/more-workspace`；`PersonalLayout` 手機分支改兩態並**共用**桌機同一組 dialog；`usePersonalTab` 維持舊 `?tab=` 四值但 UI 映射到流水／帳戶；窄螢幕將 `?drawer=settings|rates` 與 `/schedule` 正規化到 `/more/*`。觸控與從屬切換走 `src/index.css`＋既有 token。

| ID | Requirement |
|----|-------------|
| FR-001 | 窄螢幕「個人 → 帳戶」MUST 提供與寬螢幕等價的水箱月度明細、銀行繳費、繳費紀錄；點列或對應動作 MUST 開啟可關閉的流程，不得無回應。 |
| FR-002 | 窄螢幕主要導覽 MUST 為固定底欄四項：**總覽｜個人｜共享｜更多**；各項觸控高度 MUST ≥ 44。排程、設定、匯率、帳號／登出 MUST NOT 再佔一個底欄位置，MUST 從「更多」進入。 |
| FR-003 | 「個人」MUST 只有從屬切換 **流水｜帳戶**（預設流水）；觸控高度 MUST ≥ 44，且 MUST 明顯弱於底欄。「帳戶」MUST 由上而下呈現水箱、貸款、個人投資三個可辨區塊，各區塊能力不丟失（水箱明細／繳費、貸款詳情、個人投資操作仍可達）。MUST NOT 再使用四個同等分段「流水｜水箱｜貸款｜投資」。 |
| FR-004 | 共享帳本與共享投資 MUST 皆從底欄「共享」可達且彼此分開（產品邊界：共享投資簿不扣個人水箱）；窄螢幕 MUST 用該區的 list→detail，不得左右並排。區內切換若保留，觸控高度 MUST ≥ 44。 |
| FR-005 | 排程 MUST 從「更多」清單進入全寬子頁；子頁內 MUST 用 list→detail；規則明細 MUST 有「返回列表」，一次點擊回到規則列表；規則列表頁 MUST 有「返回更多」。 |
| FR-006 | 共享明細 MUST 有對應的返回（帳本列表／投資簿列表），一次點擊回到該列表；不得只靠系統返回。 |
| FR-007 | 窄螢幕主要導覽、區內切換、list→detail 返回、水箱「隱藏金額／零餘額／繳費／繳費紀錄」、個人記帳的主新增與月度統計、設定分類與帳號相關項目，觸控目標 MUST ≥ 44×44。僅圖示的動作 MUST 另有可讀名稱（可見文字或無障礙名稱）。 |
| FR-008 | 殼層 MUST 有固定的頂區狀態（品牌或產品名、同步狀態）與固定底欄（總覽｜個人｜共享｜更多）；主內容在中間區域捲動，不得改由整頁（瀏覽器文件）捲動。帳號與登出 MUST 出現在「更多」清單，不要求另做頂區漢堡選單。 |
| FR-009 | 在 375×667 視窗，頂區加主要底欄佔用的可見高度 MUST 小於 50%；總覽第一屏 MUST 看得到淨資產或等價摘要。「新增記帳」主入口 MUST 只出現在「個人 → 流水」第一屏（明顯按鈕，MUST NOT 用懸浮鈕或底欄第五鍵）。總覽 MAY 提供文字捷徑連到流水／開啟記帳，但 MUST NOT 與流水主按鈕同等級。同一屏 MUST NOT 出現兩條視覺同級的分頁列。 |
| FR-010 | 頂區同步文案過長時 MUST 截斷，不得把頂區折成兩列或擠掉品牌；底欄四項始終可見。 |
| FR-011 | 「更多」MUST 為清單頁，列出排程、設定、匯率，並顯示暱稱或 email 與登出。從目前工作畫面經「更多」進入設定、匯率或排程 MUST 在三次點擊內完成。 |
| FR-012 | 從「更多」點排程、設定或匯率 MUST 進入全寬子頁（MUST NOT 用側邊抽屜／點遮罩關掉的蓋板）；子頁頂部 MUST 有「返回更多」。設定四個分類可橫向滑到；「返回更多」可見；「分類與科目」與「帳戶」為上固定操作、下列表內捲（長列表不得連標題一起捲走也不得捲不動）。 |
| FR-013 | 水箱／貸款／記帳／月報等 overlay 關閉後 MUST 回到開啟前的畫面與選取。設定／匯率／排程子頁用「返回更多」回到更多清單，不得無故重置到總覽。切到底欄其他項後再進「更多」，MUST 停在清單而非自動重開子頁。 |
| FR-014 | 寬度跨越窄／寬斷點時，MUST 盡量保留使用者所在的產品能力與共享選取、設定分類；寬螢幕編排仍為既有桌機版面，不得套用手機導覽。 |
| FR-015 | 本 feature MUST NOT 另建一套只在手機使用的平行資料模型、MUST NOT 改變水箱／共享帳本／投資簿產品邊界、MUST NOT 把共享帳本結算寫入個人流水。允許重設窄螢幕導覽分組與主操作擺法。 |
| FR-016 | 表單文字欄在窄螢幕 MUST 維持不觸發系統強制放大的字級慣例（既有「控制項足夠大、不另做小於閱讀級的輸入框」）；同列輸入與按鈕高度須對齊。 |
| FR-017 | 共用元件若因觸控而放大，寬螢幕同一元件 MUST 仍可完成既有任務（不阻擋標題、不讓主 CTA 換行消失）。 |
| FR-018 | 現有窄螢幕深連結 MUST 仍打開對應能力：個人 `tx`（及缺省）→ 流水；`tanks`／`loans`／`invest`／舊 `portfolio` → 帳戶（並對準該區塊）；共享帳本／投資簿選取與設定分類語意不變，即使改掛在「共享」或「更多」底下。 |

**Success**: SC-001 在約 375 寬的手機視窗，已登入使用者可於 30 秒內分別開啟水箱月度明細、繳費、繳費紀錄，並能取消／關閉回到列表；三次操作皆不需把視窗拉寬。; SC-002 抽樣 375 寬畫面時，主要導覽、區內切換、list→detail 返回共 100% 控制項的可點區域 ≥ 44×44。; SC-003 同一視窗下，水箱「隱藏金額／繳費／繳費紀錄」、個人記帳主新增、設定四個分類、帳號相關主要動作，抽樣可點區域 ≥ 44×44 的比例達 100%。; SC-004 從共享帳本明細、共享投資明細、排程明細回到各自列表，皆為一次點擊、兩秒內完成，且不依賴系統返回。; SC-005 在 375×667，首屏即可看到淨資產或等價摘要，個人記帳主新增在其所在畫面第一屏可見；頂區＋主要底欄合計高度 &lt; 可見高度的 50%；同一屏沒有兩條視覺同級的分頁列。; SC-006 在 320 寬，設定子頁四個分類都能點到、「返回更多」可見；分類與科目（或帳戶）長列表可單獨直向捲、不需水平捲才能讀完整列主標。; SC-007 從總覽、個人或共享任一畫面，經「更多」於三次點擊內可到達設定、匯率或排程全寬子頁；從子頁點「返回更多」於兩秒內回到清單。; SC-008 寬度從 375 拉到 900（或反向）時，使用者所在的產品能力與共享選取仍可對應；桌機編排可用，無需重新登入。

## Data Model

本 feature **不改**財務實體或 D1 schema。下列是窄螢幕導覽／畫面狀態（URL 為真相，記憶體僅過渡）。
## Entities
### MobileNavDestination
一級底欄。
| 欄位 | 值 | 路徑 |
|------|----|------|
| 總覽 | `dashboard` | `/dashboard` |
| 個人 | `personal` | `/personal` |
| 共享 | `share` | `/share` |
| 更多 | `more` | `/more` 及 `/more/*` |
**規則**
- 恰好四項；排程／設定／匯率／登出不是一級。
- `NavLink`：`/more` 在 pathname 為 `/more` 或 prefix `/more/` 時 active。
- 桌機無此實體；桌機 Header 仍為 總覽｜個人｜共享｜排程。
### PersonalView
個人頁從屬切換（僅窄螢幕 UI）。
| 畫面 | URL `?tab=` | 內容 |
|------|-------------|------|
| 流水 | 缺省或 `tx` | `TransactionListPanel`；第一屏「新增記帳」 |
| 帳戶 | `tanks`／`loans`／`invest`（舊 `portfolio`→`invest`） | 上→下：水箱、貸款、個人投資 |
**規則**
- 預設流水（無 `tab`）。
- UI 只呈現兩個控制項；不得再 render 四個同等分段。
- `?loan=` 時 canonicalize 為 `tab=loans` 並開貸款詳情（既有）。
- 進入帳戶時若 URL 已是 loans／invest，捲到對應區塊錨點。
### MoreLeaf
更多清單上的列。
| 列 | 行為 |
|----|------|
| 暱稱／email | 展示，不可點進子頁 |
| 排程 | → `/more/schedule` |
| 設定 | → `/more/settings` |
| 匯率 | → `/more/rates` |
| 登出 | 呼叫既有 `logout` |
**子頁規則**
- 全寬；頂部「返回更多」→ `/more`（replace 或回到清單，清葉 path）。
- 底欄仍顯示，更多保持 active。
- 從子頁改點總覽／個人／共享：離開子頁；下次進更多停在清單。
### OverlaySession
仍用 overlay（非更多子頁）的流程。
| 種類 | 觸發 | 關閉後 |
|------|------|--------|
| 水箱月度明細 | 點資金位置 | 帳戶頁 |
| 繳費／繳費紀錄 | 銀行圖示 | 帳戶頁 |
| 記帳／月報 | 流水「新增記帳」／月度統計 | 流水（`drawer=report` 仍 overlay） |
| 貸款詳情 | 帳戶頁貸款列 | 帳戶頁 |
**禁止**（窄螢幕）：設定／匯率／排程當 overlay 或側邊抽屜。
### DeepLink (相容)
| 舊輸入 | 窄螢幕結果 |
|--------|------------|
| `/personal` | 流水 |
| `/personal?tab=tx` | 流水 |
| `/personal?tab=tanks` | 帳戶（水箱區塊） |

## API Contracts

### Contract: 窄螢幕一級導覽與更多

## 表面

寬度 &lt; 768 登入後殼：頂區（品牌＋同步）＋主區＋底欄四項。桌機 Header 不在本契約。

## 必須

1. 底欄 `aria-label="工作區"` 四個連結，順序固定：**總覽、個人、共享、更多**；各項可點高度 ≥ 44。
2. 路徑對應：`/dashboard`、`/personal`、`/share`、`/more`（含 `/more/*` 時「更多」為 active）。
3. **不得**再把「排程」放在底欄。
4. 頂區**不得**再提供漢堡選單作為設定／匯率／登出入口；那些只在更多清單。
5. `/more` 清單列（順序）：身分（暱稱或 email）→ 排程 → 設定 → 匯率 → 登出。除身分外每列 ≥ 44。
6. 點排程／設定／匯率進入全寬子頁；頂部控制「返回更多」→ `/more`。不得用側邊抽屜或點遮罩關閉作為主關閉。
7. 子頁開啟時底欄仍在；「更多」保持選中。
8. 窄螢幕正規化（replace，避免堆 history）：
   - `/schedule` → `/more/schedule`
   - `drawer=settings` → path `/more/settings`，保留 `settingsTab`，移除 `drawer`
   - `drawer=rates` → path `/more/rates`，移除 `drawer`
   - `drawer=report` 不轉換
9. 桌機：`/schedule` 與 `?drawer=settings|rates` 行為與本 feature 前相同。
10. 從更多子頁改點底欄總覽／個人／共享後，再進更多必須落在清單，不得自動重開子頁。

## 驗證鉤

- RTL：`MobileLayout` 有四個底欄連結，無「排程」底欄項；有「更多」。
- RTL：點更多 → 見排程／設定／匯率／登出；點設定 → 見「返回更多」與「管理設定」。
- 造訪 `/schedule`（窄、已登入）→ location 為 `/more/schedule`。
- 窄螢幕帶 `?drawer=rates` → `/more/rates` 且無 `drawer`。
- 桌機 Header 仍有「排程」tab；設定仍可由 Header 開 drawer。

### Contract: 個人流水｜帳戶與水箱流程

## 表面

窄螢幕 `/personal`：從屬切換 **流水｜帳戶**（預設流水）。桌機三欄不變。

## 必須

1. 從屬切換恰好兩項，樣式弱於底欄（見 [touch-chrome.md](./touch-chrome.md)），高度 ≥ 44。
2. **不得**再出現同等級「流水｜水箱｜貸款｜投資」四段。
3. 流水：`TransactionListPanel`；第一屏可見「新增記帳」（非懸浮、非底欄第五鍵）。
4. 帳戶：單一外層直向捲動，區塊順序 **水箱 → 貸款 → 個人投資**，各有可辨小標。
5. 水箱列點擊開啟月度明細；銀行繳費／繳費紀錄開啟對應流程；關閉後仍在帳戶、底欄仍「個人」。
6. 貸款詳情、個人投資既有操作在帳戶頁可達（不因合併分段而卸載）。
7. URL：
   - 無 `tab` 或 `tab=tx` → 流水
   - `tab=tanks|loans|invest`（`portfolio`→`invest`）→ 帳戶
   - UI 點「帳戶」且目前為流水 → 寫入 `tab=tanks`
   - UI 點「流水」→ 清除 `tab`（或 `tx` 不出現在 URL，與現況 `tx` 缺省一致）
   - `?loan=` 仍 canonicalize 為 `tab=loans` 並開詳情
8. 以 `loans`／`invest` 進入帳戶時，捲動讓對應區塊進入可視區（錨點即可）。
9. 總覽可有「前往個人工作區」類文字捷徑；**不得**在總覽放與流水同等級的大「新增記帳」。

## 驗證鉤

- RTL：窄螢幕個人有按鈕「流水」「帳戶」，無四段「水箱／貸款／投資」導覽鈕。
- RTL：點帳戶 → 見「財務水箱」與「新增貸款」「新增標的」（或等價貸款／投資主 CTA）。
- RTL：帳戶頁點資金位置／繳費 → 對應 dialog 出現（不得無回應）。
- `/personal?tab=portfolio` → 帳戶＋投資區塊（既有 canonicalize）。
- 流水第一屏 getByRole button「新增記帳」可見。

### Contract: 觸控目標與 chrome

## 表面

寬度 ≤ 767px 的導覽、從屬切換、水箱動作、更多列、主從返回。

## 必須

1. 下列控制項可點區域 ≥ 44×44：底欄四項、個人「流水｜帳戶」、共享「帳本｜投資」、list→detail 返回、水箱隱藏金額／零餘額／繳費／繳費紀錄、流水「新增記帳」與「月度統計」、更多清單列（除純展示的身分列外）、設定分類、返回更多。
2. 僅圖示的動作必須有可讀名稱（`aria-label` 或可見文字）。
3. 同一主畫面不得出現兩條視覺同級的分頁列（底欄是唯一一級；從屬切換須較弱：無同等粗底邊＋滿高色塊）。
4. 375×667：頂區＋底欄合計高度 &lt; 可見高度 50%；總覽第一屏可見淨資產；流水第一屏可見新增記帳。
5. 頂區同步文案過長時截斷，不換行擠掉品牌；底欄四項始終可見。
6. 主區捲動在 `.ft-mobile-main` 內的頁層容器；`html/body` 保持 `overflow: hidden`。帳戶頁、更多清單、共享列表／明細各自一層主捲動，避免外層 `overflow: hidden` 吃掉內層卻又不給 `overflow-y: auto`。
7. 共享「帳本｜投資」改用與個人從屬切換同一視覺層級（不得再是桌機扁 `padding: 6px 14px` 鈕）。
8. 斷點與殼層一致：觸控加大用 `max-width: 767px`（不要只做到 639px 而在 640–767 漏掉）。

## 驗證鉤

- 窄 viewport RTL／手動：繳費與返回鈕 computed min-height ≥ 44。
- 個人頁同時可見從屬切換與底欄，兩者 class／樣式可區分。
- 375×667 截圖或 layout 斷言：總覽英雄區在第一屏。

## Architecture & ADR Link

單專案 FSD。導覽殼只放 `widgets/mobile-shell`、`widgets/more-workspace`、`pages/more`。個人／共享／排程領域 UI 繼續共用既有 feature／widget，只改編排。設定與匯率**抽出面板本體**供桌機 drawer 與手機 `/more/*` 共用，避免複製表單。舊 `/schedule`、`?drawer=settings|rates` 在窄螢幕 **redirect／navigate** 到 `/more/schedule|settings|rates`，桌機不改 path。

Key decisions:
- **1. 窄螢幕「更多」用獨立 path，不用 query 假裝成第五個 drawer**: 新增 `/more`（清單）、`/more/schedule`、`/more/settings`、`/more/rates`。底欄第四項 `to: "/more"`（`NavLink` 對 `/more/*` 為 active）。
- **2. 舊 `/schedule` 與 `?drawer=` 在窄螢幕正規化到 `/more/*`**: 僅 `isMobile` 時： - 造訪 `/schedule` → replace 到 `/more/schedule`（保留既有 search 中的全域鍵）。 - `?drawer=settings` → `/more/settings`（保留 `settingsTab`，清 `drawer`）。 - `?drawer=rates` → `/more/rates`（清 `drawer`）。 - `?drawer=report` **維持 overlay**（流水月報，不是更多子頁）。 桌機：Header tab `/schedule`、漢堡／Header 開 `?drawer=`，行為不變。
- **3. 個人 URL 仍用四個 `?tab=` 值，UI 只顯示流水｜帳戶**: 保留 `PERSONAL_TABS = tx | tanks | loans | invest` 與舊 `portfolio`→`invest`。 - UI 從屬切換：`tx`（及缺省）→ 流水；其餘 → 帳戶。 - 點「帳戶」且目前不是 tanks/loans/invest 時，寫入 `tab=tanks` 作為帳戶規範值。 - `?tab=loans|invest`／`?loan=` 仍開帳戶頁並捲到對應區塊（`id`＋`scrollIntoView`）。
- **4. 去掉手機頂區漢堡；帳號／登出只在更多清單**: `MobileLayout` 頂區只留品牌＋同步。不再掛漢堡選單、不再在殼層 portal 設定／匯率 drawer。登出、暱稱／email 在 `/more` 清單。
- **5. 設定／匯率抽出面板本體，桌機 drawer 與手機子頁共用**: 將 `SettingsDrawer`／`ExchangeRateDrawer` 的**內容**抽成可 `variant: drawer | page`（或獨立 `*Panel` 由 drawer 與 more 子頁組裝）。手機 page variant：全寬、頂部「返回更多」、無 overlay 點遮罩關閉。桌機維持 portal drawer。
- **6. 手機個人早期 return 必須掛上與桌機相同的 dialog**: `PersonalLayout` 把 `TankMonthlyDetailsDialog`／`BankBillPayDialog`／`BankBillHistoryDialog`（及既有貸款詳情若只在 LoansPanel 內則不動）抽到兩分支都 render 的共同區塊；手機「帳戶」堆疊 `TankSummary`＋`LoansPanel`＋`PersonalPortfolioPanel`。
- **7. 帳戶頁單一外層捲動，關閉水箱卡內層 flex 捲動**: 手機 `personalTab` 落在帳戶時，外層 `.ft-mobile-scroll` 直向捲整頁；`TankSummary` 在此模式不要 `flex:1`＋內層 `overflow-y: auto`（可用 prop 或窄螢幕＋父層標記）。流水頁維持現況列表捲動。
- **8. 從屬切換樣式（個人流水｜帳戶、共享帳本｜投資）**: 共用 CSS（例如 `.ft-subnav`）：底線／chip、高 ≥ 44、視覺明顯弱於底欄（較矮色塊、無底欄同等 `border-top` 高亮）。共享現況 `tabBtn` padding 6px 改走此 class。
- **9. 觸控 44 的落地點**: 以 `@media (max-width: 767px)` 覆蓋：水箱繳費／紀錄／隱藏金額、共享返回、設定分類（既有 639px 規則擴到 767 與底欄一致）、更多清單列。流水 `.action-btn` 已 ≥ 44。表單列維持 `--ft-control-h: 40` 僅用於同列 input＋鈕對齊。
- **10. 測試策略**: RTL 鎖導覽與個人兩態／dialog 掛載／更多返回；`urlPageUi`＋App 級 redirect 測正規化；Playwright 窄螢幕改斷言底欄「更多」而非「排程」。不新 Workers 測。

Full decision record: [docs/adr/047-mobile-ui-polish.md](../docs/adr/047-mobile-ui-polish.md).
