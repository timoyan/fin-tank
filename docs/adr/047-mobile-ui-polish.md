# ADR 047: 窄螢幕 UI 打磨（layout／component）

**Date**: 2026-09-27
**Status**: Accepted

## Context

全面重設寬度 &lt; 768 的資訊架構，對齊常見手機財務 App：**底欄 總覽｜個人｜共享｜更多**；個人只留從屬切換 **流水｜帳戶**（帳戶頁垂直堆疊水箱→貸款→個人投資）；「新增記帳」只在流水第一屏；**更多**為清單，排程／設定／匯率為全寬子頁＋返回更多。同步修好窄螢幕水箱明細／繳費／紀錄未掛載、觸控 &lt; 44、主從捲動。桌機 Header／三欄／設定抽屜不變。不新建 `features/mobile`、不改財務 store／產品邊界。 技術手段：`MobileLayout` 底欄改掛 `/more`；新增 `pages/more`＋`widgets/more-workspace`；`PersonalLayout` 手機分支改兩態並**共用**桌機同一組 dialog；`usePersonalTab` 維持舊 `?tab=` 四值但 UI 映射到流水／帳戶；窄螢幕將 `?drawer=settings|rates` 與 `/schedule` 正規化到 `/more/*`。觸控與從屬切換走 `src/index.css`＋既有 token。

## Decision

1. **1. 窄螢幕「更多」用獨立 path，不用 query 假裝成第五個 drawer** — 新增 `/more`（清單）、`/more/schedule`、`/more/settings`、`/more/rates`。底欄第四項 `to: "/more"`（`NavLink` 對 `/more/*` 為 active）。

2. **2. 舊 `/schedule` 與 `?drawer=` 在窄螢幕正規化到 `/more/*`** — 僅 `isMobile` 時： - 造訪 `/schedule` → replace 到 `/more/schedule`（保留既有 search 中的全域鍵）。 - `?drawer=settings` → `/more/settings`（保留 `settingsTab`，清 `drawer`）。 - `?drawer=rates` → `/more/rates`（清 `drawer`）。 - `?drawer=report` **維持 overlay**（流水月報，不是更多子頁）。 桌機：Header tab `/schedule`、漢堡／Header 開 `?drawer=`，行為不變。

3. **3. 個人 URL 仍用四個 `?tab=` 值，UI 只顯示流水｜帳戶** — 保留 `PERSONAL_TABS = tx | tanks | loans | invest` 與舊 `portfolio`→`invest`。 - UI 從屬切換：`tx`（及缺省）→ 流水；其餘 → 帳戶。 - 點「帳戶」且目前不是 tanks/loans/invest 時，寫入 `tab=tanks` 作為帳戶規範值。 - `?tab=loans|invest`／`?loan=` 仍開帳戶頁並捲到對應區塊（`id`＋`scrollIntoView`）。

4. **4. 去掉手機頂區漢堡；帳號／登出只在更多清單** — `MobileLayout` 頂區只留品牌＋同步。不再掛漢堡選單、不再在殼層 portal 設定／匯率 drawer。登出、暱稱／email 在 `/more` 清單。

5. **5. 設定／匯率抽出面板本體，桌機 drawer 與手機子頁共用** — 將 `SettingsDrawer`／`ExchangeRateDrawer` 的**內容**抽成可 `variant: drawer | page`（或獨立 `*Panel` 由 drawer 與 more 子頁組裝）。手機 page variant：全寬、頂部「返回更多」、無 overlay 點遮罩關閉。桌機維持 portal drawer。

6. **6. 手機個人早期 return 必須掛上與桌機相同的 dialog** — `PersonalLayout` 把 `TankMonthlyDetailsDialog`／`BankBillPayDialog`／`BankBillHistoryDialog`（及既有貸款詳情若只在 LoansPanel 內則不動）抽到兩分支都 render 的共同區塊；手機「帳戶」堆疊 `TankSummary`＋`LoansPanel`＋`PersonalPortfolioPanel`。

7. **7. 帳戶頁單一外層捲動，關閉水箱卡內層 flex 捲動** — 手機 `personalTab` 落在帳戶時，外層 `.ft-mobile-scroll` 直向捲整頁；`TankSummary` 在此模式不要 `flex:1`＋內層 `overflow-y: auto`（可用 prop 或窄螢幕＋父層標記）。流水頁維持現況列表捲動。

8. **8. 從屬切換樣式（個人流水｜帳戶、共享帳本｜投資）** — 共用 CSS（例如 `.ft-subnav`）：底線／chip、高 ≥ 44、視覺明顯弱於底欄（較矮色塊、無底欄同等 `border-top` 高亮）。共享現況 `tabBtn` padding 6px 改走此 class。

9. **9. 觸控 44 的落地點** — 以 `@media (max-width: 767px)` 覆蓋：水箱繳費／紀錄／隱藏金額、共享返回、設定分類（既有 639px 規則擴到 767 與底欄一致）、更多清單列。流水 `.action-btn` 已 ≥ 44。表單列維持 `--ft-control-h: 40` 僅用於同列 input＋鈕對齊。

10. **10. 測試策略** — RTL 鎖導覽與個人兩態／dialog 掛載／更多返回；`urlPageUi`＋App 級 redirect 測正規化；Playwright 窄螢幕改斷言底欄「更多」而非「排程」。不新 Workers 測。

11. **Structure** — 單專案 FSD。導覽殼只放 `widgets/mobile-shell`、`widgets/more-workspace`、`pages/more`。個人／共享／排程領域 UI 繼續共用既有 feature／widget，只改編排。設定與匯率**抽出面板本體**供桌機 drawer 與手機 `/more/*` 共用，避免複製表單。舊 `/schedule`、`?drawer=settings|rates` 在窄螢幕 **redirect／navigate** 到 `/more/schedule|settings|rates`，桌機不改 path。

## Consequences

- **Positive**: 新增 `/more`（清單）、`/more/schedule`、`/more/settings`、`/more/rates`。底欄第四項 `to: "/more"`（`NavLink` 對 `/more/*` 為 active）。
- **Negative**: Items explicitly deferred in plan/research remain out of scope.
